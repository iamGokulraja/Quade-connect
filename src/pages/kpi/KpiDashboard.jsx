import { useMemo, useState } from "react";
import {
  RefreshCw, Lock, Unlock, Download, TrendingUp, TrendingDown, Minus,
  SlidersHorizontal, Trophy, Search, ArrowUpDown, Plus, Users, AlertTriangle, Award,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Page, Card, Loading, Empty, Modal, Field, inputCls, btnPrimary, btnGhost } from "../../components/ui";
import { useMe, usePeople, useTeams, useProjects, personName } from "../../hooks/queries";
import {
  useActiveKpiSettings, useKpiMonthlyScores, useKpiScoreDetails, useKpiMutations,
} from "../../hooks/kpi";
import { KPI_RATING_STYLE } from "../../lib/qcFormula";
import { downloadXlsx } from "../../lib/xlsx";
import { ROLE_BASE, ROLE_LABEL } from "../../lib/constants";
import toast from "../../lib/toast";

const currentMonthStr = () => new Date().toISOString().slice(0, 7);

function MiniBar({ items, max = 100, color = "bg-blue-500" }) {
  if (!items.length) return <p className="py-6 text-center text-xs text-slate-500">No data calculated for this selection.</p>;
  return (
    <div className="space-y-3">
      {items.map((it) => (
        <div key={it.label} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="truncate text-slate-300">{it.label}</span>
            <span className="ml-2 font-semibold text-white">{it.display ?? `${Number(it.value).toFixed(1)}`}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div className={`h-full rounded-full ${it.color || color}`} style={{ width: `${Math.min(100, (Number(it.value || 0) / Math.max(max, 1)) * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function MatrixCell({ score, weight, missing, onClick }) {
  if (missing || score === null || score === undefined) {
    return (
      <button onClick={onClick} className="w-full rounded-lg border border-dashed border-slate-700/80 px-2 py-1.5 text-left text-[11px] text-slate-500 hover:border-slate-500">
        N/A
      </button>
    );
  }
  const s = Number(score);
  const w = Number(weight || 0);
  const barColor = s >= 90 ? "bg-emerald-500" : s >= 80 ? "bg-green-500" : s >= 70 ? "bg-sky-500" : s >= 60 ? "bg-amber-500" : "bg-red-500";
  return (
    <button onClick={onClick} className="w-full rounded-lg p-1.5 text-left transition hover:bg-slate-800/70" title={`Score ${s.toFixed(1)} · Weight ${w}%`}>
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-mono font-bold text-white">{s.toFixed(0)}</span>
        <span className="text-[10px] text-slate-400">{w}%</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, s)}%` }} />
      </div>
    </button>
  );
}

export default function KpiDashboard() {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const base = ROLE_BASE[me?.role] || "/admin";
  const [month, setMonth] = useState(currentMonthStr);
  const monthDate = `${month}-01`;
  const [tab, setTab] = useState("matrix"); // 'matrix' | 'charts'

  const { map: peopleMap = {} } = usePeople();
  const { data: teams = [] } = useTeams();
  const { data: projects = [] } = useProjects();
  const { active: settings } = useActiveKpiSettings();
  const { data: allScores = [], isLoading } = useKpiMonthlyScores();
  const { data: details = [] } = useKpiScoreDetails(monthDate);
  const { calculateMonth, lockMonth, addAdjustment } = useKpiMutations();

  const [search, setSearch] = useState("");
  const [fRole, setFRole] = useState("");
  const [fTeam, setFTeam] = useState("");
  const [fRating, setFRating] = useState("");
  const [sortBy, setSortBy] = useState("overall_kpi");
  const [sortDir, setSortDir] = useState("desc");

  const [detailModal, setDetailModal] = useState(null);
  const [employeeModal, setEmployeeModal] = useState(null);
  const [adjDelta, setAdjDelta] = useState("0");
  const [adjComp, setAdjComp] = useState("overall");
  const [adjReason, setAdjReason] = useState("");

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const monthScores = useMemo(() => allScores.filter((s) => s.reporting_month === monthDate), [allScores, monthDate]);
  const isLocked = useMemo(() => monthScores.some((s) => s.is_locked), [monthScores]);

  const filtered = useMemo(() => {
    return monthScores
      .filter((s) => {
        const name = personName(peopleMap, s.user_id).toLowerCase();
        if (search && !name.includes(search.toLowerCase())) return false;
        if (fRole && s.role_at_calc !== fRole) return false;
        if (fTeam && s.team_id_at_calc !== fTeam) return false;
        if (fRating && s.rating !== fRating) return false;
        return true;
      })
      .sort((a, b) => {
        const av = Number(a[sortBy] ?? -1);
        const bv = Number(b[sortBy] ?? -1);
        return sortDir === "desc" ? bv - av : av - bv;
      });
  }, [monthScores, peopleMap, search, fRole, fTeam, fRating, sortBy, sortDir]);

  const summary = useMemo(() => {
    const valid = filtered.filter((s) => s.overall_kpi != null);
    const avg = valid.length ? valid.reduce((a, b) => a + Number(b.overall_kpi), 0) / valid.length : 0;
    return {
      totalStaff: filtered.length,
      avgKpi: valid.length ? avg.toFixed(1) : "—",
      topPerformers: filtered.filter((s) => ["Outstanding", "Excellent"].includes(s.rating)).length,
      needsAttention: filtered.filter((s) => ["Needs Improvement", "At Risk"].includes(s.rating)).length,
      outstanding: filtered.filter((s) => s.rating === "Outstanding").length,
      excellent: filtered.filter((s) => s.rating === "Excellent").length,
      good: filtered.filter((s) => s.rating === "Good").length,
      needsImp: filtered.filter((s) => s.rating === "Needs Improvement").length,
      atRisk: filtered.filter((s) => s.rating === "At Risk").length,
    };
  }, [filtered]);

  const monthlyTrend = useMemo(() => {
    const byM = new Map();
    allScores.filter((s) => s.overall_kpi != null).forEach((s) => {
      const m = s.reporting_month.slice(0, 7);
      const arr = byM.get(m) || [];
      arr.push(Number(s.overall_kpi));
      byM.set(m, arr);
    });
    return [...byM.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-6).map(([m, vals]) => ({
      label: m,
      value: vals.reduce((a, b) => a + b, 0) / vals.length,
    }));
  }, [allScores]);

  const ratingDist = [
    { label: "Outstanding (90-100)", value: summary.outstanding, color: "bg-emerald-600" },
    { label: "Excellent (80-89)", value: summary.excellent, color: "bg-green-500" },
    { label: "Good (70-79)", value: summary.good, color: "bg-sky-500" },
    { label: "Needs Improvement (60-69)", value: summary.needsImp, color: "bg-amber-500" },
    { label: "At Risk (<60)", value: summary.atRisk, color: "bg-red-500" },
  ];

  const compAverages = useMemo(() => {
    const avg = (field) => {
      const arr = filtered.filter((s) => s[field] != null).map((s) => Number(s[field]));
      return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    };
    return [
      { label: "Attendance", value: avg("attendance_score"), color: "bg-blue-500" },
      { label: "On-time", value: avg("ontime_score"), color: "bg-cyan-500" },
      { label: "Task Delivery", value: avg("task_delivery_score"), color: "bg-indigo-500" },
      { label: "Drawing Quality", value: avg("drawing_quality_score"), color: "bg-emerald-500" },
      { label: "Ownership", value: avg("ownership_score"), color: "bg-violet-500" },
    ];
  }, [filtered]);

  const teamPerf = useMemo(() => {
    const map = new Map();
    filtered.filter((s) => s.overall_kpi != null).forEach((s) => {
      const k = teamMap.get(s.team_id_at_calc)?.name || "No Team";
      const arr = map.get(k) || [];
      arr.push(Number(s.overall_kpi));
      map.set(k, arr);
    });
    return [...map.entries()].map(([label, vals]) => ({
      label,
      value: vals.reduce((a, b) => a + b, 0) / vals.length,
    })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [filtered, teamMap]);

  const toggleSort = (col) => {
    if (sortBy === col) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else { setSortBy(col); setSortDir("desc"); }
  };

  const handleCalculate = async () => {
    try {
      const count = await calculateMonth.mutateAsync({ monthDate });
      toast.success(`Calculated KPI scores for ${count} staff for ${month}.`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleLock = async () => {
    try {
      await lockMonth.mutateAsync({ monthDate, lock: !isLocked });
      toast.success(!isLocked ? `KPI report for ${month} locked.` : `KPI report for ${month} unlocked.`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleApplyAdjustment = async (e) => {
    e.preventDefault();
    if (!employeeModal || !adjReason.trim()) return;
    try {
      await addAdjustment.mutateAsync({
        reporting_month: monthDate,
        user_id: employeeModal.user_id,
        component: adjComp,
        delta: Number(adjDelta),
        reason: adjReason.trim(),
        created_by: me?.id,
      });
      await calculateMonth.mutateAsync({ monthDate, userId: employeeModal.user_id });
      toast.success("Adjustment applied and KPI updated.");
      setAdjDelta("0"); setAdjReason(""); setEmployeeModal(null);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleExportExcel = () => {
    const detailMap = new Map(details.map((d) => [`${d.user_id}:${d.component}`, d]));
    const sheet1 = {
      name: "Monthly KPI Summary",
      columns: [
        { header: "Employee", value: (r) => personName(peopleMap, r.user_id) },
        { header: "Role", value: (r) => ROLE_LABEL[r.role_at_calc] || r.role_at_calc },
        { header: "Team", value: (r) => teamMap.get(r.team_id_at_calc)?.name || "—" },
        { header: "Department", value: (r) => r.department_at_calc || "—" },
        { header: "Attendance Score", value: (r) => r.attendance_score != null ? Number(r.attendance_score) : "N/A" },
        { header: "On-time Score", value: (r) => r.ontime_score != null ? Number(r.ontime_score) : "N/A" },
        { header: "Task Delivery Score", value: (r) => r.task_delivery_score != null ? Number(r.task_delivery_score) : "N/A" },
        { header: "Drawing Grade Score", value: (r) => r.drawing_quality_score != null ? Number(r.drawing_quality_score) : "No Grade" },
        { header: "Ownership Score", value: (r) => r.ownership_score != null ? Number(r.ownership_score) : "N/A" },
        { header: "Overall KPI", value: (r) => r.overall_kpi != null ? Number(r.overall_kpi) : "Insufficient Data" },
        { header: "Rating", value: (r) => r.rating || "Insufficient Data" },
        { header: "Trend Delta", value: (r) => r.trend_delta != null ? Number(r.trend_delta) : "—" },
      ],
      rows: filtered,
    };
    const sheet2 = {
      name: "Attendance Details",
      columns: [
        { header: "Employee", value: (r) => personName(peopleMap, r.user_id) },
        { header: "Expected Days", value: (r) => detailMap.get(`${r.user_id}:attendance`)?.raw_metrics?.expected_days ?? 0 },
        { header: "Attendance Days", value: (r) => detailMap.get(`${r.user_id}:attendance`)?.raw_metrics?.present_days ?? 0 },
        { header: "Approved Leave", value: (r) => detailMap.get(`${r.user_id}:attendance`)?.raw_metrics?.approved_leave ?? 0 },
        { header: "Holidays", value: (r) => detailMap.get(`${r.user_id}:attendance`)?.raw_metrics?.holidays ?? 0 },
        { header: "On-time Days", value: (r) => detailMap.get(`${r.user_id}:ontime`)?.raw_metrics?.ontime_days ?? 0 },
        { header: "Late Days", value: (r) => detailMap.get(`${r.user_id}:ontime`)?.raw_metrics?.late_days ?? 0 },
        { header: "Attendance Score", value: (r) => r.attendance_score != null ? Number(r.attendance_score) : "N/A" },
        { header: "On-time Score", value: (r) => r.ontime_score != null ? Number(r.ontime_score) : "N/A" },
      ],
      rows: filtered,
    };
    const taskRows = [];
    filtered.forEach((r) => {
      (detailMap.get(`${r.user_id}:task_delivery`)?.source_records || []).forEach((t) => {
        taskRows.push({
          employee: personName(peopleMap, r.user_id),
          task: t.title || "Task",
          project: projectMap.get(t.project_id)?.name || "—",
          priority: t.priority || "medium",
          due_date: t.due_date || "",
          completed_at: t.completed_at ? String(t.completed_at).slice(0, 10) : "",
          status: t.status || "",
          days_late: Number(t.days_late || 0),
          score: Number(t.credit ?? 0) * 100,
        });
      });
    });
    const sheet3 = {
      name: "Task Delivery Details",
      columns: [
        { header: "Employee", key: "employee" }, { header: "Task", key: "task" },
        { header: "Project", key: "project" }, { header: "Priority", key: "priority" },
        { header: "Due Date", key: "due_date" }, { header: "Completion Date", key: "completed_at" },
        { header: "Status", key: "status" }, { header: "Days Late", key: "days_late" }, { header: "Task Score", key: "score" },
      ],
      rows: taskRows,
    };
    const qcRows = [];
    filtered.forEach((r) => {
      (detailMap.get(`${r.user_id}:drawing_quality`)?.source_records || []).forEach((q) => {
        qcRows.push({
          employee: personName(peopleMap, r.user_id),
          project: projectMap.get(q.project_id)?.name || "—",
          revision: q.revision_code || "—",
          grade: q.grade || "—",
          score: Number(q.score ?? 0),
          reviewed_at: q.reviewed_at ? String(q.reviewed_at).slice(0, 10) : "",
        });
      });
    });
    const sheet4 = {
      name: "QC Quality Details",
      columns: [
        { header: "Employee", key: "employee" }, { header: "Project", key: "project" },
        { header: "Revision", key: "revision" }, { header: "PDF Grade", key: "grade" },
        { header: "Quality Score", key: "score" }, { header: "Review Date", key: "reviewed_at" },
      ],
      rows: qcRows,
    };
    const sheet5 = {
      name: "Ownership Details",
      columns: [
        { header: "Employee", value: (r) => personName(peopleMap, r.user_id) },
        { header: "Task Updates", value: (r) => detailMap.get(`${r.user_id}:ownership`)?.raw_metrics?.status_updates ?? 0 },
        { header: "Comments", value: (r) => detailMap.get(`${r.user_id}:ownership`)?.raw_metrics?.comments_count ?? 0 },
        { header: "Worklogs (Hours)", value: (r) => detailMap.get(`${r.user_id}:ownership`)?.raw_metrics?.logged_hours ?? 0 },
        { header: "Responsibility Score", value: (r) => r.ownership_score != null ? Number(r.ownership_score) : "N/A" },
      ],
      rows: filtered,
    };
    const sheet6 = {
      name: "KPI Settings",
      columns: [{ header: "Setting", key: "k" }, { header: "Value", key: "v" }],
      rows: [
        { k: "Reporting Month", v: month },
        { k: "Formula Version", v: `v${settings?.version_number || 1}` },
        { k: "Weights", v: `Att ${settings?.attendance_weight}% | On-time ${settings?.ontime_weight}% | Task ${settings?.task_delivery_weight}% | QC ${settings?.drawing_quality_weight}% | Own ${settings?.ownership_weight}%` },
        { k: "Late Cutoff (IST)", v: settings?.late_cutoff || "08:30" },
      ],
    };
    downloadXlsx(`QUADE_KPI_Report_${month}.xlsx`, [sheet1, sheet2, sheet3, sheet4, sheet5, sheet6]);
    toast.success(`Downloaded QUADE_KPI_Report_${month}.xlsx (6 sheets).`);
  };

  const selectedDetailRecord = useMemo(() => {
    if (!detailModal) return null;
    return details.find((d) => d.user_id === detailModal.scoreRow.user_id && d.component === detailModal.component) || null;
  }, [detailModal, details]);

  return (
    <Page
      eyebrow="Performance"
      title="KPI Monitoring"
      subtitle="Clear monthly overview of staff attendance, delivery, drawing quality, and ownership."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <input type="month" className="rounded-lg border border-slate-700 bg-[#111C32] px-3 py-2 text-sm text-white" value={month} onChange={(e) => setMonth(e.target.value)} />
          <button onClick={handleCalculate} disabled={calculateMonth.isPending || isLocked} className={btnGhost}>
            <RefreshCw size={15} className={calculateMonth.isPending ? "animate-spin" : ""} /> Recalculate
          </button>
          {monthScores.length > 0 && (
            <button onClick={handleToggleLock} disabled={lockMonth.isPending} className={btnGhost}>
              {isLocked ? <><Unlock size={15} /> Unlock</> : <><Lock size={15} /> Lock</>}
            </button>
          )}
          <button onClick={() => navigate(`${base}/kpi-settings`)} className={btnGhost}><SlidersHorizontal size={15} /> Settings</button>
          <button onClick={handleExportExcel} className={btnPrimary}><Download size={15} /> Export Excel</button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* 4 Clean Headline Cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-blue-500/25 bg-[#111C32] p-5">
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Staff Evaluated</span><Users size={16} className="text-blue-400" /></div>
            <p className="mt-2 text-3xl font-bold text-white">{summary.totalStaff}</p>
          </div>
          <div className="rounded-2xl border border-sky-500/25 bg-[#111C32] p-5">
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Average KPI</span><Trophy size={16} className="text-sky-400" /></div>
            <p className="mt-2 text-3xl font-bold text-white">{summary.avgKpi}</p>
          </div>
          <div className="rounded-2xl border border-emerald-500/25 bg-[#111C32] p-5">
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Top Performers (80+)</span><Award size={16} className="text-emerald-400" /></div>
            <p className="mt-2 text-3xl font-bold text-emerald-300">{summary.topPerformers}</p>
          </div>
          <div className="rounded-2xl border border-amber-500/25 bg-[#111C32] p-5">
            <div className="flex items-center justify-between text-xs text-slate-400"><span>Needs Attention (&lt;70)</span><AlertTriangle size={16} className="text-amber-400" /></div>
            <p className="mt-2 text-3xl font-bold text-amber-300">{summary.needsAttention}</p>
          </div>
        </div>

        {/* Tabs + Compact Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-slate-800 bg-[#111C32] p-1">
            <button onClick={() => setTab("matrix")} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === "matrix" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
              Employee KPI Matrix ({filtered.length})
            </button>
            <button onClick={() => setTab("charts")} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === "charts" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
              Charts & Trends
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-52">
              <Search size={14} className="absolute left-3 top-3 text-slate-400" />
              <input className={`${inputCls} pl-8`} placeholder="Search staff..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className="rounded-xl border border-slate-700 bg-[#0D172A] px-3 py-2.5 text-sm text-white" value={fRole} onChange={(e) => setFRole(e.target.value)}>
              <option value="">All Roles</option>
              <option value="employee">Employee</option>
              <option value="team_lead">Team Lead</option>
              <option value="project_manager">Project Manager</option>
            </select>
            <select className="rounded-xl border border-slate-700 bg-[#0D172A] px-3 py-2.5 text-sm text-white" value={fTeam} onChange={(e) => setFTeam(e.target.value)}>
              <option value="">All Teams</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <select className="rounded-xl border border-slate-700 bg-[#0D172A] px-3 py-2.5 text-sm text-white" value={fRating} onChange={(e) => setFRating(e.target.value)}>
              <option value="">All Ratings</option>
              {["Outstanding", "Excellent", "Good", "Needs Improvement", "At Risk"].map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        </div>

        {tab === "matrix" ? (
          <Card
            title={`KPI Matrix — ${month}`}
            subtitle="Click any score bar to see how it was calculated, or click a person's name to adjust."
            actions={isLocked && <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300"><Lock size={12} /> Locked</span>}
          >
            {isLoading ? <Loading /> : filtered.length === 0 ? (
              <Empty icon={Trophy} title="No KPI data for this month yet" text="Click Recalculate above to compute scores from attendance, tasks, and QC grades." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <thead className="border-b border-slate-700/70 bg-[#0D172A] text-xs uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      {[
                        ["attendance_score", "Attendance"],
                        ["ontime_score", "On-time"],
                        ["task_delivery_score", "Tasks"],
                        ["drawing_quality_score", "Drawing QC"],
                        ["ownership_score", "Ownership"],
                        ["overall_kpi", "Overall"],
                      ].map(([col, label]) => (
                        <th key={col} className="px-3 py-3">
                          <button onClick={() => toggleSort(col)} className="inline-flex items-center gap-1 hover:text-white">{label} <ArrowUpDown size={12} /></button>
                        </th>
                      ))}
                      <th className="px-3 py-3">Rating</th>
                      <th className="px-3 py-3">Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filtered.map((row) => {
                      const ew = row.effective_weights || {};
                      const miss = new Set(row.missing_components || []);
                      return (
                        <tr key={row.id} className="hover:bg-slate-800/35">
                          <td className="px-4 py-3">
                            <button onClick={() => setEmployeeModal(row)} className="text-left hover:underline">
                              <p className="font-semibold text-white">{personName(peopleMap, row.user_id)}</p>
                              <p className="text-[11px] text-slate-400">{ROLE_LABEL[row.role_at_calc] || row.role_at_calc} · {teamMap.get(row.team_id_at_calc)?.name || "—"}</p>
                            </button>
                          </td>
                          <td className="w-28 px-2 py-2"><MatrixCell score={row.attendance_score} weight={ew.attendance} missing={miss.has("attendance")} onClick={() => setDetailModal({ scoreRow: row, component: "attendance" })} /></td>
                          <td className="w-28 px-2 py-2"><MatrixCell score={row.ontime_score} weight={ew.ontime} missing={miss.has("ontime")} onClick={() => setDetailModal({ scoreRow: row, component: "ontime" })} /></td>
                          <td className="w-28 px-2 py-2"><MatrixCell score={row.task_delivery_score} weight={ew.task_delivery} missing={miss.has("task_delivery")} onClick={() => setDetailModal({ scoreRow: row, component: "task_delivery" })} /></td>
                          <td className="w-28 px-2 py-2"><MatrixCell score={row.drawing_quality_score} weight={ew.drawing_quality} missing={miss.has("drawing_quality")} onClick={() => setDetailModal({ scoreRow: row, component: "drawing_quality" })} /></td>
                          <td className="w-28 px-2 py-2"><MatrixCell score={row.ownership_score} weight={ew.ownership} missing={miss.has("ownership")} onClick={() => setDetailModal({ scoreRow: row, component: "ownership" })} /></td>
                          <td className="px-3 py-3 font-mono text-base font-extrabold text-white">{row.overall_kpi != null ? Number(row.overall_kpi).toFixed(1) : "—"}</td>
                          <td className="px-3 py-3">
                            {row.rating ? <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${KPI_RATING_STYLE[row.rating] || ""}`}>{row.rating}</span> : <span className="text-xs text-slate-500">Insufficient</span>}
                          </td>
                          <td className="px-3 py-3 text-xs font-semibold">
                            {row.trend_delta == null ? <span className="text-slate-500">—</span>
                              : Number(row.trend_delta) > 0 ? <span className="inline-flex items-center gap-0.5 text-emerald-400"><TrendingUp size={13} /> +{Number(row.trend_delta).toFixed(1)}</span>
                                : Number(row.trend_delta) < 0 ? <span className="inline-flex items-center gap-0.5 text-red-400"><TrendingDown size={13} /> {Number(row.trend_delta).toFixed(1)}</span>
                                  : <span className="inline-flex items-center gap-0.5 text-slate-400"><Minus size={13} /> 0.0</span>}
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
            <Card title="Monthly KPI Trend" subtitle="Organization average KPI over recent months"><div className="p-5"><MiniBar items={monthlyTrend} /></div></Card>
            <Card title="Rating Distribution" subtitle="Staff count per rating band"><div className="p-5"><MiniBar items={ratingDist} max={Math.max(filtered.length, 1)} /></div></Card>
            <Card title="Component Averages" subtitle="Average score across all 5 KPI pillars"><div className="p-5"><MiniBar items={compAverages} /></div></Card>
            <Card title="Team Performance" subtitle="Average KPI by team"><div className="p-5"><MiniBar items={teamPerf} color="bg-emerald-500" /></div></Card>
          </div>
        )}
      </div>

      {/* Component Detail Modal */}
      {detailModal && (
        <Modal
          title={`${detailModal.component.replace("_", " ").toUpperCase()} — ${personName(peopleMap, detailModal.scoreRow.user_id)}`}
          subtitle={`Month: ${month}`}
          onClose={() => setDetailModal(null)}
        >
          {selectedDetailRecord ? (
            <div className="space-y-4 text-sm">
              <p className="rounded-xl bg-[#0D172A] p-3 text-xs text-blue-200">{selectedDetailRecord.formula_explanation}</p>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(selectedDetailRecord.raw_metrics || {}).map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-slate-800 bg-[#0D172A] p-3">
                    <p className="text-[11px] uppercase text-slate-400">{k.replace(/_/g, " ")}</p>
                    <p className="mt-1 font-mono text-base font-bold text-white">{v == null ? "—" : String(v)}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : <p className="text-sm text-slate-400">No calculation breakdown stored yet.</p>}
        </Modal>
      )}

      {/* Employee Adjustment Modal */}
      {employeeModal && (
        <Modal
          title={personName(peopleMap, employeeModal.user_id)}
          subtitle={`Overall KPI: ${employeeModal.overall_kpi ?? "N/A"} (${employeeModal.rating || "Insufficient Data"})`}
          onClose={() => setEmployeeModal(null)}
        >
          <div className="space-y-4">
            <div className="rounded-xl bg-[#0D172A] p-3 text-xs text-slate-300">
              <p>Previous Month: <strong className="text-white">{employeeModal.previous_month_kpi ?? "—"}</strong></p>
              <p className="mt-1">Missing Components: <strong className="text-amber-300">{employeeModal.missing_components?.length ? employeeModal.missing_components.join(", ") : "None"}</strong></p>
            </div>
            {!isLocked && (
              <form onSubmit={handleApplyAdjustment} className="space-y-3 border-t border-slate-800 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-400">Add Audited KPI Adjustment</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Component">
                    <select className={inputCls} value={adjComp} onChange={(e) => setAdjComp(e.target.value)}>
                      <option value="overall">Overall KPI</option>
                      <option value="attendance">Attendance</option>
                      <option value="ontime">On-time</option>
                      <option value="task_delivery">Task Delivery</option>
                      <option value="drawing_quality">Drawing Quality</option>
                      <option value="ownership">Ownership</option>
                    </select>
                  </Field>
                  <Field label="Delta (-50 to +50)">
                    <input type="number" step="0.5" min="-50" max="50" className={inputCls} required value={adjDelta} onChange={(e) => setAdjDelta(e.target.value)} />
                  </Field>
                </div>
                <Field label="Reason">
                  <input className={inputCls} required placeholder="Reason for adjustment..." value={adjReason} onChange={(e) => setAdjReason(e.target.value)} />
                </Field>
                <button type="submit" className={btnPrimary} disabled={addAdjustment.isPending}><Plus size={15} /> Apply & Recalculate</button>
              </form>
            )}
          </div>
        </Modal>
      )}
    </Page>
  );
}
