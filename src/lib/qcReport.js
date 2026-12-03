import { DEFAULT_QC_FORMULA, scoreToQcGrade } from "./qcFormula";

// Name-wise / project-wise / month-wise QC averages, worked out from the real PDF reviews (no extra database objects).
// "Name" = the CAD engineer who owns the PDF. A project grade is the average of that person's PDF grades in the project;
// a month grade is the average of every PDF graded in that month.

const monthOf = (iso) => (iso || "").slice(0, 7);

export const reviewOwner = (review, revMap, pdfMap) => {
  const rev = revMap.get(review.revision_id);
  return rev?.assigned_engineer_id || pdfMap.get(review.pdf_id)?.assigned_engineer_id || rev?.submitted_by || null;
};

// One grade per PDF inside the period: the approved one first, then the newest. (Formula rule "every revision" keeps all.)
export function countedReviews(reviews, formula = DEFAULT_QC_FORMULA) {
  if (formula?.revision_month_rule && formula.revision_month_rule !== "latest_approved") return reviews;
  const best = new Map();
  for (const r of reviews) {
    const cur = best.get(r.pdf_id);
    const better = !cur
      || (r.status === "approved" && cur.status !== "approved")
      || (r.status === cur.status && (r.reviewed_at || "") > (cur.reviewed_at || ""));
    if (better) best.set(r.pdf_id, r);
  }
  return [...best.values()];
}

const pointsOf = (r, formula) => Number((formula?.grade_score_map || DEFAULT_QC_FORMULA.grade_score_map)[r.quality_grade] ?? 0);

// average score of a list of PDF reviews (plain, or weighted by page count when the formula says so)
export function averageOf(reviews, formula = DEFAULT_QC_FORMULA) {
  if (!reviews.length) return { score: null, grade: null, pdfs: 0, pages: 0 };
  const pages = reviews.reduce((s, r) => s + Number(r.page_count || 0), 0);
  const weighted = formula?.project_agg_method === "page_weighted" && pages > 0;
  const score = weighted
    ? reviews.reduce((s, r) => s + pointsOf(r, formula) * Number(r.page_count || 0), 0) / pages
    : reviews.reduce((s, r) => s + pointsOf(r, formula), 0) / reviews.length;
  const rounded = Math.round(score * 10) / 10;
  return { score: rounded, grade: scoreToQcGrade(rounded), pdfs: new Set(reviews.map((r) => r.pdf_id)).size, pages };
}

const mean = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
const group = (list, keyFn) => { const m = new Map(); list.forEach((x) => { const k = keyFn(x); if (k != null) (m.get(k) || m.set(k, []).get(k)).push(x); }); return m; };
const withGrade = (score) => ({ score, grade: score == null ? null : scoreToQcGrade(score) });

// Each person -> every project they worked on, with the average of their PDFs in that project.
export function nameReport(reviews, { revMap, pdfMap, formula }) {
  const counted = countedReviews(reviews, formula).map((r) => ({ ...r, _owner: reviewOwner(r, revMap, pdfMap) }));
  return [...group(counted, (r) => r._owner)].map(([personId, rows]) => {
    const projects = [...group(rows, (r) => r.project_id)].map(([projectId, rs]) => ({ projectId, ...averageOf(rs, formula) }))
      .sort((a, b) => b.score - a.score);
    return { personId, projects, pdfs: rows.length, ...withGrade(mean(projects.map((p) => p.score))) };
  }).sort((a, b) => b.score - a.score);
}

// Each project -> every person who delivered PDFs in it. The project grade is the average of all its PDFs.
export function projectReport(reviews, { revMap, pdfMap, formula }) {
  const counted = countedReviews(reviews, formula).map((r) => ({ ...r, _owner: reviewOwner(r, revMap, pdfMap) }));
  return [...group(counted, (r) => r.project_id)].map(([projectId, rows]) => {
    const people = [...group(rows, (r) => r._owner)].map(([personId, rs]) => ({ personId, ...averageOf(rs, formula) })).sort((a, b) => b.score - a.score);
    return { projectId, people, ...averageOf(rows, formula) };
  }).sort((a, b) => b.score - a.score);
}

// Each month -> every person, with the average of all their PDFs graded in that month.
export function monthReport(reviews, { revMap, pdfMap, formula }) {
  return [...group(reviews, (r) => monthOf(r.reviewed_at))].map(([month, rows]) => {
    const counted = countedReviews(rows, formula).map((r) => ({ ...r, _owner: reviewOwner(r, revMap, pdfMap) }));
    const people = [...group(counted, (r) => r._owner)].map(([personId, rs]) => ({
      personId, projects: new Set(rs.map((r) => r.project_id)).size, ...averageOf(rs, formula),
    })).sort((a, b) => b.score - a.score);
    return { month, people, pdfs: counted.length, ...withGrade(mean(people.map((p) => p.score))) };
  }).sort((a, b) => (a.month < b.month ? 1 : -1));
}
