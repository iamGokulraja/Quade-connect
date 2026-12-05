import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileText, FolderKanban, CheckCircle2, AlertTriangle, Clock,
  SlidersHorizontal, ArrowRight, BarChart3, Layers, Search,
} from "lucide-react";
import { Page, Card, Loading, Empty, inputCls, btnGhost } from "../../components/ui";
import { useMe, useProjects, usePeople, personName } from "../../hooks/queries";
import {
  useQcProjectAssignments, useQcDrawings, useQcPdfs,
  useQcRevisions, useQcPdfReviews,
} from "../../hooks/qc";
import {
  ERROR_CATEGORIES, QC_GRADES, QC_GRADE_STYLE, QC_GRADE_BAR,
  REVISION_STATUS_LABEL, REVISION_STATUS_STYLE,
} from "../../lib/qcFormula";
import { ROLE_BASE } from "../../lib/constants";

function SimpleBarList({ items, maxVal, colorClass = "bg-blue-500", emptyText = "No data yet" }) {
  if (!items.length) return <p className="py-8 text-center text-xs text-slate-500">{emptyText}</p>;
  const top = Math.max(maxVal || Math.max(...items.map((i) => i.value), 1), 1);
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="truncate text-slate-300">{item.label}</span>
            <span className="ml-2 shrink-0 font-semibold text-white">{item.display ?? item.value}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div className={`h-full rounded-full ${item.color || colorClass}`} style={{ width: `${Math.min(100, (item.value / top) * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function QcDashboard() {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const base = ROLE_BASE[me?.role] || "/qc";
  const { data: projects = [], isLoading: pLoad } = useProjects();
  const { data: peopleList = [], map: peopleMap = {} } = usePeople();
  const { data: assignments = [] } = useQcProjectAssignments();
  const { data: drawings = [], isLoading: dLoad } = useQcDrawings();
  const { data: pdfs = [], isLoading: pdfLoad } = useQcPdfs();
  const { data: revisions = [] } = useQcRevisions();
  const { data: reviews = [], isLoading: rLoad } = useQcPdfReviews();

  const [tab, setTab] = useState("queue"); // 'queue' | 'analytics'
  const [showFilters, setShowFilters] = useState(false);
  const [search, setSearch] = useState("");
  const [fProject, setFProject] = useState("");
  const [fGrade, setFGrade] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [fEngineer, setFEngineer] = useState("");

  const assignedProjectIds = useMemo(() => {
    if (!me || me.role === "admin" || me.role === "hr") return new Set(projects.map((p) => p.id));
    const mine = assignments.filter((a) => a.qc_user_id === me.id).map((a) => a.project_id);
    return mine.length ? new Set(mine) : new Set(projects.map((p) => p.id));
  }, [assignments, projects, me]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const drawingMap = useMemo(() => new Map(drawings.map((d) => [d.id, d])), [drawings]);
  const pdfMap = useMemo(() => new Map(pdfs.map((p) => [p.id, p])), [pdfs]);
  const reviewByRev = useMemo(() => new Map(reviews.map((r) => [r.revision_id, r])), [reviews]);

  const filteredRevisions = useMemo(() => {
    return revisions.filter((rev) => {
      if (!assignedProjectIds.has(rev.project_id)) return false;
      const review = reviewByRev.get(rev.id);
      const pdf = pdfMap.get(rev.pdf_id);
      const projName = projectMap.get(rev.project_id)?.name || "";
      const drwName = drawingMap.get(rev.drawing_id)?.name || "";
      const q = search.trim().toLowerCase();
      if (q && !`${projName} ${drwName} ${pdf?.file_name || ""} ${rev.revision_code}`.toLowerCase().includes(q)) return false;
      if (fProject && rev.project_id !== fProject) return false;
      if (fGrade && review?.quality_grade !== fGrade) return false;
      if (fStatus && rev.review_status !== fStatus) return false;
      if (fEngineer && (rev.assigned_engineer_id || pdf?.assigned_engineer_id) !== fEngineer) return false;
      return true;
    });
  }, [revisions, reviewByRev, assignedProjectIds, pdfMap, projectMap, drawingMap, search, fProject, fGrade, fStatus, fEngineer]);

  const filteredReviews = useMemo(() => {
    const ids = new Set(filteredRevisions.map((r) => r.id));
    return reviews.filter((r) => ids.has(r.revision_id));
  }, [reviews, filteredRevisions]);

  const stats = useMemo(() => {
    const gradeCounts = { "A+": 0, A: 0, B: 0, C: 0, D: 0 };
    filteredReviews.forEach((r) => {
      if (r.status !== "draft" && gradeCounts[r.quality_grade] !== undefined) gradeCounts[r.quality_grade] += 1;
    });
    return {
      projects: fProject ? 1 : assignedProjectIds.size,
      pdfs: pdfs.filter((p) => assignedProjectIds.has(p.project_id) && (!fProject || p.project_id === fProject)).length,
      pending: filteredRevisions.filter((r) => ["pending", "in_progress", "rework_submitted", "re_review"].includes(r.review_status)).length,
      rework: filteredRevisions.filter((r) => r.review_status === "rework_requested").length,
      completed: filteredRevisions.filter((r) => ["reviewed", "approved"].includes(r.review_status)).length,
      gradeCounts,
    };
  }, [assignedProjectIds, pdfs, filteredRevisions, filteredReviews, fProject]);

  const gradeDist = QC_GRADES.map((g) => ({ label: `Grade ${g}`, value: stats.gradeCounts[g] || 0, color: QC_GRADE_BAR[g] }));
  const commonCategories = useMemo(() => ERROR_CATEGORIES.map((c) => ({
    label: c.label,
    value: filteredReviews.reduce((s, r) => s + Number(r[c.key] || 0), 0),
    color: c.defaultClass === "basic" ? "bg-sky-500" : "bg-orange-500",
  })).sort((a, b) => b.value - a.value), [filteredReviews]);

  const projectPerf = useMemo(() => {
    const byP = new Map();
    filteredReviews.filter((r) => r.status !== "draft").forEach((r) => {
      const arr = byP.get(r.project_id) || [];
      arr.push(Number(r.error_density || 0));
      byP.set(r.project_id, arr);
    });
    return [...byP.entries()].map(([pid, vals]) => {
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      return { label: projectMap.get(pid)?.name || "Project", value: Number(avg.toFixed(2)), display: `${avg.toFixed(2)} avg density` };
    }).sort((a, b) => a.value - b.value).slice(0, 6);
  }, [filteredReviews, projectMap]);

  const basicVsCritical = useMemo(() => [
    { label: "Basic Errors (×1)", value: filteredReviews.reduce((s, r) => s + Number(r.basic_errors || 0), 0), color: "bg-sky-500" },
    { label: "Critical Errors (×3)", value: filteredReviews.reduce((s, r) => s + Number(r.critical_errors || 0), 0), color: "bg-red-500" },
  ], [filteredReviews]);

  const loading = pLoad || dLoad || pdfLoad || rLoad;
  const activeFilterCount = [fProject, fGrade, fStatus, fEngineer].filter(Boolean).length;

  return (
    <Page
      eyebrow="Quality Control"
      title="QC Dashboard"
      subtitle="See what needs review today, inspect PDF grades at a glance, and jump straight into any file."
      actions={
        <div className="flex flex-wrap gap-2">
          <button onClick={() => navigate(`${base}/drawings`)} className={btnGhost}>
            <Layers size={16} /> Drawings & PDFs
          </button>
          <button onClick={() => navigate(`${base}/reviews`)} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
            Start PDF Review <ArrowRight size={16} />
          </button>
        </div>
      }
    >
      {loading ? <Loading text="Loading QC overview..." /> : (
        <div className="space-y-6">
          {/* 4 Simple Headline Cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-blue-500/25 bg-[#111C32] p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Assigned Projects</span>
                <FolderKanban size={16} className="text-blue-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-white">{stats.projects}</p>
              <p className="mt-1 text-xs text-slate-500">{stats.pdfs} PDF files total</p>
            </div>
            <div className="rounded-2xl border border-amber-500/25 bg-[#111C32] p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Needs QC Review</span>
                <Clock size={16} className="text-amber-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-amber-300">{stats.pending}</p>
              <p className="mt-1 text-xs text-slate-500">Pending & re-review queue</p>
            </div>
            <div className="rounded-2xl border border-red-500/25 bg-[#111C32] p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Sent for Rework</span>
                <AlertTriangle size={16} className="text-red-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-red-300">{stats.rework}</p>
              <p className="mt-1 text-xs text-slate-500">Waiting on CAD engineer</p>
            </div>
            <div className="rounded-2xl border border-emerald-500/25 bg-[#111C32] p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Completed Reviews</span>
                <CheckCircle2 size={16} className="text-emerald-400" />
              </div>
              <p className="mt-2 text-3xl font-bold text-emerald-300">{stats.completed}</p>
              <p className="mt-1 text-xs text-slate-500">Reviewed & approved PDFs</p>
            </div>
          </div>

          {/* Compact PDF Grade Strip */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-[#111C32] px-4 py-3">
            <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-slate-400">PDF Grades:</span>
            {QC_GRADES.map((g) => (
              <button
                key={g}
                onClick={() => setFGrade((cur) => (cur === g ? "" : g))}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${QC_GRADE_STYLE[g]} ${fGrade === g ? "ring-2 ring-white/50" : "opacity-90 hover:opacity-100"}`}
              >
                <span>{g}</span>
                <span className="rounded bg-black/25 px-1.5 py-0.5 font-mono">{stats.gradeCounts[g] || 0}</span>
              </button>
            ))}
            {fGrade && <button onClick={() => setFGrade("")} className="ml-auto text-xs text-blue-400 hover:underline">Clear grade filter</button>}
          </div>

          {/* Clean Tabs + Search + Collapsible Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-slate-800 bg-[#111C32] p-1">
              <button
                onClick={() => setTab("queue")}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === "queue" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}
              >
                Review Queue ({filteredRevisions.length})
              </button>
              <button
                onClick={() => setTab("analytics")}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === "analytics" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}
              >
                Charts & Breakdown
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-60">
                <Search size={15} className="absolute left-3 top-3 text-slate-400" />
                <input className={`${inputCls} pl-9`} placeholder="Search project, PDF, rev..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <button onClick={() => setShowFilters((s) => !s)} className={btnGhost}>
                <SlidersHorizontal size={15} /> Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ""}
              </button>
            </div>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-800 bg-[#111C32] p-4 sm:grid-cols-2 lg:grid-cols-4">
              <select className={inputCls} value={fProject} onChange={(e) => setFProject(e.target.value)}>
                <option value="">All Projects</option>
                {projects.filter((p) => assignedProjectIds.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select className={inputCls} value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
                <option value="">All Statuses</option>
                {Object.entries(REVISION_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select className={inputCls} value={fEngineer} onChange={(e) => setFEngineer(e.target.value)}>
                <option value="">All CAD Engineers</option>
                {peopleList.filter((u) => ["employee", "team_lead"].includes(u.role)).map((u) => <option key={u.id} value={u.id}>{u.full_name || "Unnamed user"}</option>)}
              </select>
              <button onClick={() => { setFProject(""); setFGrade(""); setFStatus(""); setFEngineer(""); setSearch(""); }} className={btnGhost}>
                Reset All Filters
              </button>
            </div>
          )}

          {tab === "queue" ? (
            <Card title="PDF Revisions Queue" subtitle="Click Review on any row to open the PDF and enter the 7 error counts.">
              {filteredRevisions.length === 0 ? (
                <Empty icon={FileText} title="No PDF revisions yet" text="Go to Drawings & PDFs to add a drawing and upload your first PDF." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-700/70 bg-[#0D172A] text-xs uppercase text-slate-400">
                      <tr>
                        <th className="px-4 py-3">PDF & Revision</th>
                        <th className="px-4 py-3">Project / Drawing</th>
                        <th className="px-4 py-3">CAD Engineer</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Density</th>
                        <th className="px-4 py-3">Grade</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {filteredRevisions.slice(0, 30).map((rev) => {
                        const pdf = pdfMap.get(rev.pdf_id);
                        const review = reviewByRev.get(rev.id);
                        return (
                          <tr key={rev.id} className="hover:bg-slate-800/40">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-white">{pdf?.file_name || "PDF"}</p>
                              <p className="text-xs text-blue-400">{rev.revision_code} · {rev.page_count} pages</p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="text-slate-200">{projectMap.get(rev.project_id)?.name || "—"}</p>
                              <p className="text-xs text-slate-400">{drawingMap.get(rev.drawing_id)?.name || "—"}</p>
                            </td>
                            <td className="px-4 py-3 text-slate-300">{personName(peopleMap, rev.assigned_engineer_id || pdf?.assigned_engineer_id)}</td>
                            <td className="px-4 py-3">
                              <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${REVISION_STATUS_STYLE[rev.review_status] || ""}`}>
                                {REVISION_STATUS_LABEL[rev.review_status] || rev.review_status}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-200">{review ? Number(review.error_density).toFixed(2) : "—"}</td>
                            <td className="px-4 py-3">
                              {review ? (
                                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${QC_GRADE_STYLE[review.quality_grade]}`}>{review.quality_grade}</span>
                              ) : <span className="text-xs text-slate-500">Pending</span>}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button onClick={() => navigate(`${base}/reviews?revision=${rev.id}`)} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">
                                Review
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card title="PDF Grade Distribution" subtitle="Count of individual PDFs per grade">
                <div className="p-5"><SimpleBarList items={gradeDist} /></div>
              </Card>
              <Card title="Top Error Categories" subtitle="Most frequent issues across all 7 categories">
                <div className="p-5"><SimpleBarList items={commonCategories} /></div>
              </Card>
              <Card title="Basic vs Critical Errors" subtitle="Total error counts">
                <div className="p-5"><SimpleBarList items={basicVsCritical} /></div>
              </Card>
              <Card title="Project Average Density" subtitle="Lower error density means higher drawing quality">
                <div className="p-5"><SimpleBarList items={projectPerf} emptyText="No completed project reviews yet" /></div>
              </Card>
            </div>
          )}
        </div>
      )}
    </Page>
  );
}
