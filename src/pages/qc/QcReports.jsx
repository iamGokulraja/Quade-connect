import { useMemo, useState } from "react";
import { Download, RefreshCw, Lock, Unlock, Award, FileSpreadsheet, Calendar, ChevronDown, FolderKanban, Users } from "lucide-react";
import { Page, Card, Loading, Empty, btnPrimary, btnGhost } from "../../components/ui";
import { useMe, useProjects, usePeople, personName } from "../../hooks/queries";
import { useActiveQcFormula } from "../../hooks/qc";
import {
  useQcPdfs, useQcRevisions, useQcPdfReviews,
  useQcMonthlyOverallGrades, useQcMutations,
} from "../../hooks/qc";
import { QC_GRADE_STYLE, QC_GRADE_MEANING, scoreToQcGrade } from "../../lib/qcFormula";
import { monthReport, nameReport, projectReport } from "../../lib/qcReport";
import { downloadXlsx } from "../../lib/xlsx";
import toast from "../../lib/toast";

const currentMonthStr = () => new Date().toISOString().slice(0, 7);

export default function QcReports() {
  const { data: me } = useMe();
  const isQc = me?.role === "qc";
  const canManage = ["qc", "admin"].includes(me?.role);
  const [month, setMonth] = useState(currentMonthStr);
  const [tab, setTab] = useState("names");   // names | months | projects
  const [allTime, setAllTime] = useState(true);
  const monthDate = `${month}-01`;

  const { data: projects = [] } = useProjects();
  const { map: peopleMap = {} } = usePeople();
  const { data: pdfs = [] } = useQcPdfs();
  const { data: revisions = [] } = useQcRevisions();
  const { data: reviews = [], isLoading } = useQcPdfReviews();
  const { data: overallMonthlyList = [] } = useQcMonthlyOverallGrades();
  const { calculateMonthlyQc, lockMonthlyQc } = useQcMutations();

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const pdfMap = useMemo(() => new Map(pdfs.map((p) => [p.id, p])), [pdfs]);
  const revMap = useMemo(() => new Map(revisions.map((r) => [r.id, r])), [revisions]);
  const { active: formula } = useActiveQcFormula();

  const overallRecord = useMemo(
    () => overallMonthlyList.find((o) => o.reporting_month === monthDate) || null,
    [overallMonthlyList, monthDate]
  );

  const monthReviews = useMemo(
    () => reviews.filter((r) => r.status !== "draft" && (r.reviewed_at || "").slice(0, 7) === month),
    [reviews, month]
  );

  const ctx = useMemo(() => ({ revMap, pdfMap, formula }), [revMap, pdfMap, formula]);
  const finished = useMemo(() => reviews.filter((r) => r.status !== "draft" && r.reviewed_at), [reviews]);
  const scoped = allTime ? finished : monthReviews;
  const byName = useMemo(() => nameReport(scoped, ctx), [scoped, ctx]);
  const byProject = useMemo(() => projectReport(scoped, ctx), [scoped, ctx]);
  const byMonth = useMemo(() => monthReport(finished, ctx), [finished, ctx]);
  const nameOf = (id) => (id ? personName(peopleMap, id) : "Unassigned");
  const projName = (id) => projectMap.get(id)?.name || "Project";

  const handleCalculate = async () => {
    try {
      const res = await calculateMonthlyQc.mutateAsync(monthDate);
      toast.success(`Updated monthly QC grades for ${month} (${res?.eligible_projects || 0} projects).`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleLock = async () => {
    try {
      const nextLock = !overallRecord?.is_locked;
      await lockMonthlyQc.mutateAsync({ monthDate, lock: nextLock });
      toast.success(nextLock ? `QC report for ${month} locked.` : `QC report for ${month} unlocked.`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleExportExcel = () => {
    const sheets = [
      {
        name: "Name-wise (project grades)",
        columns: [{ header: "Name", key: "name" }, { header: "Project", key: "project" }, { header: "PDFs", key: "pdfs" }, { header: "Project Score", key: "score" }, { header: "Project Grade", key: "grade" }],
        rows: byName.flatMap((n) => n.projects.map((p) => ({ name: nameOf(n.personId), project: projName(p.projectId), pdfs: p.pdfs, score: p.score, grade: p.grade }))),
      },
      {
        name: "Month-wise (by name)",
        columns: [{ header: "Month", key: "month" }, { header: "Name", key: "name" }, { header: "Projects", key: "projects" }, { header: "PDFs", key: "pdfs" }, { header: "Average Score", key: "score" }, { header: "Grade", key: "grade" }],
        rows: byMonth.flatMap((m) => m.people.map((p) => ({ month: m.month, name: nameOf(p.personId), projects: p.projects, pdfs: p.pdfs, score: p.score, grade: p.grade }))),
      },
      {
        name: "Project-wise (by name)",
        columns: [{ header: "Project", key: "project" }, { header: "Name", key: "name" }, { header: "PDFs", key: "pdfs" }, { header: "Score", key: "score" }, { header: "Grade", key: "grade" }],
        rows: byProject.flatMap((pr) => pr.people.map((p) => ({ project: projName(pr.projectId), name: nameOf(p.personId), pdfs: p.pdfs, score: p.score, grade: p.grade }))),
      },
    ];
    downloadXlsx(`QUADE_QC_Reports_${allTime ? "all-time" : month}.xlsx`, sheets);
    toast.success("Excel downloaded (name-wise, month-wise and project-wise sheets).");
  };

  const TABS = [
    { key: "names", label: "Name-wise", icon: Users, n: byName.length },
    { key: "months", label: "Month-wise", icon: Calendar, n: byMonth.length },
    { key: "projects", label: "Project-wise", icon: FolderKanban, n: byProject.length },
  ];

  return (
    <Page
      eyebrow="Quality Control Reports"
      title="QC Grade Reports"
      subtitle="Every grade is an average of PDF grades: per person per project, per person per month, and per project."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-700 bg-[#111C32] p-0.5 text-sm">
            <button onClick={() => setAllTime(true)} className={`rounded-md px-3 py-1.5 font-semibold ${allTime ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>All time</button>
            <button onClick={() => setAllTime(false)} className={`rounded-md px-3 py-1.5 font-semibold ${!allTime ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>One month</button>
          </div>
          {!allTime && <input type="month" className="rounded-lg border border-slate-700 bg-[#111C32] px-3 py-2 text-sm text-white" value={month} onChange={(e) => setMonth(e.target.value)} />}
          {canManage && (
            <>
              <button onClick={handleCalculate} disabled={calculateMonthlyQc.isPending || overallRecord?.is_locked} className={btnGhost} title="Refresh the stored monthly grades used by KPI">
                <RefreshCw size={15} className={calculateMonthlyQc.isPending ? "animate-spin" : ""} /> Refresh
              </button>
              {overallRecord && (
                <button onClick={handleToggleLock} disabled={lockMonthlyQc.isPending} className={btnGhost}>
                  {overallRecord.is_locked ? <><Unlock size={15} /> Unlock</> : <><Lock size={15} /> Lock</>}
                </button>
              )}
            </>
          )}
          <button onClick={handleExportExcel} className={btnPrimary}><Download size={15} /> Export Excel</button>
        </div>
      }
    >
      {isLoading ? <Loading /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="People graded" value={byName.length} />
            <Stat label="Projects graded" value={byProject.length} />
            <Stat label="PDFs graded" value={byName.reduce((s, n) => s + n.pdfs, 0)} />
            <div className="rounded-2xl border border-slate-700/70 bg-[#111C32] p-4">
              <p className="text-xs uppercase tracking-wider text-slate-400">{allTime ? "Overall" : month} average</p>
              {byProject.length ? (
                <div className="mt-1.5 flex items-center gap-3">
                  <GradeChip grade={nameAvg(byProject).grade} big />
                  <span className="font-mono text-lg font-bold text-white">{nameAvg(byProject).score}<span className="text-xs font-normal text-slate-400"> / 100</span></span>
                </div>
              ) : <p className="mt-2 text-sm text-slate-500">No grades yet</p>}
            </div>
          </div>

          {overallRecord?.is_locked && <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300"><Lock size={12} /> {month} is locked</span>}

          <div className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-[#111C32] p-1">
            {TABS.map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)} className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === t.key ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
                <t.icon size={15} /> {t.label} <span className="rounded-full bg-black/30 px-1.5 text-[11px]">{t.n}</span>
              </button>
            ))}
          </div>

          {tab === "names" && (byName.length === 0 ? <NoData /> : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {byName.map((n) => (
                <Card key={n.personId || "none"} className="overflow-hidden">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-700/60 px-5 py-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-blue-600/25 text-sm font-bold text-blue-200">{nameOf(n.personId).charAt(0).toUpperCase()}</span>
                      <div className="min-w-0"><p className="truncate font-bold text-white">{nameOf(n.personId)}</p><p className="text-xs text-slate-400">{n.projects.length} project{n.projects.length === 1 ? "" : "s"} · {n.pdfs} PDF{n.pdfs === 1 ? "" : "s"}</p></div>
                    </div>
                    <div className="text-right"><GradeChip grade={n.grade} big /><p className="mt-1 font-mono text-[11px] text-slate-400">{n.score} / 100 overall</p></div>
                  </div>
                  <ul className="divide-y divide-slate-800">
                    {n.projects.map((p) => (
                      <li key={p.projectId} className="flex items-center gap-3 px-5 py-3">
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-100">{projName(p.projectId)}</p><p className="text-xs text-slate-500">average of {p.pdfs} PDF{p.pdfs === 1 ? "" : "s"}</p></div>
                        <ScoreBar score={p.score} /><GradeChip grade={p.grade} />
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          ))}

          {tab === "months" && (byMonth.length === 0 ? <NoData /> : (
            <div className="space-y-3">
              {byMonth.map((m, i) => <MonthBlock key={m.month} m={m} nameOf={nameOf} defaultOpen={i === 0} />)}
            </div>
          ))}

          {tab === "projects" && (byProject.length === 0 ? <NoData /> : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {byProject.map((pr) => (
                <Card key={pr.projectId} className="overflow-hidden">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-700/60 px-5 py-4">
                    <div className="min-w-0"><p className="truncate font-bold text-white">{projName(pr.projectId)}</p><p className="text-xs text-slate-400">average of {pr.pdfs} PDF{pr.pdfs === 1 ? "" : "s"}</p></div>
                    <div className="text-right"><GradeChip grade={pr.grade} big /><p className="mt-1 font-mono text-[11px] text-slate-400">{pr.score} / 100</p></div>
                  </div>
                  <ul className="divide-y divide-slate-800">
                    {pr.people.map((p) => (
                      <li key={p.personId || "none"} className="flex items-center gap-3 px-5 py-3">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-700 text-xs font-bold text-slate-200">{nameOf(p.personId).charAt(0).toUpperCase()}</span>
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-100">{nameOf(p.personId)}</p><p className="text-xs text-slate-500">{p.pdfs} PDF{p.pdfs === 1 ? "" : "s"}</p></div>
                        <ScoreBar score={p.score} /><GradeChip grade={p.grade} />
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          ))}
        </div>
      )}
    </Page>
  );
}

const nameAvg = (rows) => { const s = Math.round((rows.reduce((a, r) => a + r.score, 0) / rows.length) * 10) / 10; return { score: s, grade: scoreToQcGrade(s) }; };

function Stat({ label, value }) {
  return <div className="rounded-2xl border border-slate-700/70 bg-[#111C32] p-4"><p className="text-xs uppercase tracking-wider text-slate-400">{label}</p><p className="mt-1.5 text-2xl font-bold text-white">{value}</p></div>;
}
function GradeChip({ grade, big }) {
  if (!grade) return <span className="text-slate-500">—</span>;
  return <span className={`inline-block rounded-full border font-bold ${big ? "px-3.5 py-1 text-lg" : "px-2.5 py-0.5 text-xs"} ${QC_GRADE_STYLE[grade]}`} title={QC_GRADE_MEANING[grade]}>{grade}</span>;
}
function ScoreBar({ score }) {
  return <div className="hidden w-28 sm:block"><div className="h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-blue-500" style={{ width: `${Math.max(2, Math.min(100, score))}%` }} /></div><p className="mt-0.5 text-right font-mono text-[10px] text-slate-500">{score}</p></div>;
}
function NoData() {
  return <Empty icon={FileSpreadsheet} title="No graded PDFs for this period" text="Grades appear here as soon as QC submits, approves or sends PDFs for rework." />;
}
function MonthBlock({ m, nameOf, defaultOpen }) {
  const [open, setOpen] = useState(defaultOpen);
  const label = new Date(`${m.month}-01T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return (
    <Card className="overflow-hidden">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left">
        <div><p className="font-bold text-white">{label}</p><p className="text-xs text-slate-400">{m.people.length} {m.people.length === 1 ? "person" : "people"} · {m.pdfs} PDF{m.pdfs === 1 ? "" : "s"}</p></div>
        <div className="flex items-center gap-3"><span className="font-mono text-sm text-slate-300">{m.score} / 100</span><GradeChip grade={m.grade} big /><ChevronDown size={18} className={`text-slate-500 transition ${open ? "rotate-180" : ""}`} /></div>
      </button>
      {open && (
        <div className="overflow-x-auto border-t border-slate-700/60">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0D172A] text-xs uppercase text-slate-400"><tr><th className="px-5 py-2.5">Name</th><th className="px-5 py-2.5">Projects</th><th className="px-5 py-2.5">PDFs graded</th><th className="px-5 py-2.5">Average</th><th className="px-5 py-2.5">Grade</th></tr></thead>
            <tbody className="divide-y divide-slate-800">
              {m.people.map((p) => (
                <tr key={p.personId || "none"} className="hover:bg-slate-800/40">
                  <td className="px-5 py-2.5 font-semibold text-white">{nameOf(p.personId)}</td>
                  <td className="px-5 py-2.5 text-slate-300">{p.projects}</td>
                  <td className="px-5 py-2.5 text-slate-300">{p.pdfs}</td>
                  <td className="px-5 py-2.5 font-mono text-slate-200">{p.score} / 100</td>
                  <td className="px-5 py-2.5"><GradeChip grade={p.grade} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
