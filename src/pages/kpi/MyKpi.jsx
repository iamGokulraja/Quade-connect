import { useMemo, useState } from "react";
import { Trophy, TrendingUp, TrendingDown, Minus, Lightbulb, Info } from "lucide-react";
import { Page, Card, Loading, Empty, Modal } from "../../components/ui";
import { useMe } from "../../hooks/queries";
import { useMyKpiHistory, useKpiScoreDetails } from "../../hooks/kpi";
import { KPI_RATING_STYLE } from "../../lib/qcFormula";

const COMPONENTS = [
  { key: "attendance", field: "attendance_score", label: "Attendance", desc: "Working days present" },
  { key: "ontime", field: "ontime_score", label: "On-time", desc: "Punctual check-ins" },
  { key: "task_delivery", field: "task_delivery_score", label: "Task Delivery", desc: "On-time task completion" },
  { key: "drawing_quality", field: "drawing_quality_score", label: "Drawing Quality", desc: "QC PDF grades" },
  { key: "ownership", field: "ownership_score", label: "Ownership", desc: "Updates, logs & rework" },
];

const barTone = (s) => (s >= 90 ? "bg-emerald-500" : s >= 80 ? "bg-green-500" : s >= 70 ? "bg-sky-500" : s >= 60 ? "bg-amber-500" : "bg-red-500");

export default function MyKpi() {
  const { data: me } = useMe();
  const { data: history = [], isLoading } = useMyKpiHistory(me?.id);
  const [selectedMonth, setSelectedMonth] = useState("");
  const [tab, setTab] = useState("overview"); // 'overview' | 'history'
  const [openComponent, setOpenComponent] = useState(null);

  const activeRow = useMemo(() => {
    if (!history.length) return null;
    if (selectedMonth) return history.find((h) => h.reporting_month === selectedMonth) || history[0];
    return history[0];
  }, [history, selectedMonth]);

  const { data: details = [] } = useKpiScoreDetails(activeRow?.reporting_month || null, me?.id || null);

  const suggestions = useMemo(() => {
    if (!activeRow) return [];
    const tips = [];
    if (activeRow.attendance_score != null && Number(activeRow.attendance_score) < 85) {
      tips.push("Record daily check-in/out consistently and submit approved leave for planned absences.");
    }
    if (activeRow.ontime_score != null && Number(activeRow.ontime_score) < 85) {
      tips.push("Check in before the company IST cutoff time to boost your On-time score.");
    }
    if (activeRow.task_delivery_score != null && Number(activeRow.task_delivery_score) < 80) {
      tips.push("Prioritize High and Urgent tasks before their due dates and flag external blockers early.");
    }
    if (activeRow.drawing_quality_score != null && Number(activeRow.drawing_quality_score) < 80) {
      tips.push("Double-check drawings before submitting PDFs to QC to reduce critical errors and rework.");
    }
    if (activeRow.ownership_score != null && Number(activeRow.ownership_score) < 80) {
      tips.push("Keep task statuses updated, log work hours, and resolve QC rework promptly.");
    }
    if (tips.length === 0) {
      tips.push("Great job this month! Keep maintaining steady attendance, on-time delivery, and high drawing quality.");
    }
    return tips;
  }, [activeRow]);

  const selectedDetail = useMemo(
    () => details.find((d) => d.component === openComponent) || null,
    [details, openComponent]
  );

  return (
    <Page
      eyebrow="Personal Performance"
      title="My KPI"
      subtitle="Your private monthly KPI score, breakdown by area, and 12-month progress."
      actions={
        history.length > 0 && (
          <select
            className="rounded-lg border border-slate-700 bg-[#111C32] px-3 py-2 text-sm text-white"
            value={activeRow?.reporting_month || ""}
            onChange={(e) => setSelectedMonth(e.target.value)}
          >
            {history.map((h) => (
              <option key={h.id} value={h.reporting_month}>
                {h.reporting_month.slice(0, 7)} {h.is_locked ? "(Final)" : "(Draft)"}
              </option>
            ))}
          </select>
        )
      }
    >
      {isLoading ? <Loading text="Loading your KPI..." /> : !activeRow ? (
        <Empty icon={Trophy} title="No KPI score yet" text="Your monthly KPI will appear here once Admin or HR runs the monthly calculation." />
      ) : (
        <div className="space-y-6">
          {/* Clean Hero Banner */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="flex items-center justify-between rounded-2xl border border-blue-500/30 bg-[#111C32] p-5 md:col-span-2">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">Overall KPI · {activeRow.reporting_month.slice(0, 7)}</p>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="font-mono text-4xl font-extrabold text-white">
                    {activeRow.overall_kpi != null ? Number(activeRow.overall_kpi).toFixed(1) : "—"}
                  </span>
                  <span className="text-sm text-slate-400">/ 100</span>
                </div>
              </div>
              {activeRow.rating ? (
                <span className={`rounded-2xl border px-4 py-2 text-sm font-bold ${KPI_RATING_STYLE[activeRow.rating] || ""}`}>
                  {activeRow.rating}
                </span>
              ) : <span className="text-xs text-slate-400">Insufficient Data</span>}
            </div>

            <div className="rounded-2xl border border-slate-700/70 bg-[#111C32] p-5">
              <p className="text-xs uppercase tracking-wider text-slate-400">Compared to Last Month</p>
              <div className="mt-2 text-2xl font-bold">
                {activeRow.trend_delta == null ? <span className="text-slate-500">First month</span>
                  : Number(activeRow.trend_delta) > 0 ? <span className="inline-flex items-center gap-1 text-emerald-400"><TrendingUp size={22} /> +{Number(activeRow.trend_delta).toFixed(1)}</span>
                    : Number(activeRow.trend_delta) < 0 ? <span className="inline-flex items-center gap-1 text-red-400"><TrendingDown size={22} /> {Number(activeRow.trend_delta).toFixed(1)}</span>
                      : <span className="inline-flex items-center gap-1 text-slate-400"><Minus size={22} /> No change</span>}
              </div>
              <p className="mt-1 text-xs text-slate-500">Previous: {activeRow.previous_month_kpi ?? "—"}</p>
            </div>
          </div>

          {/* 2 Clean Tabs */}
          <div className="inline-flex rounded-xl border border-slate-800 bg-[#111C32] p-1">
            <button onClick={() => setTab("overview")} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === "overview" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
              Score Breakdown
            </button>
            <button onClick={() => setTab("history")} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === "history" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
              12-Month History ({history.length})
            </button>
          </div>

          {tab === "overview" ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {COMPONENTS.map((c) => {
                  const score = activeRow[c.field];
                  const weight = Number(activeRow.effective_weights?.[c.key] || 0);
                  const missing = (activeRow.missing_components || []).includes(c.key) || score == null;
                  return (
                    <button
                      key={c.key}
                      onClick={() => setOpenComponent(c.key)}
                      className="rounded-2xl border border-slate-700/70 bg-[#111C32] p-4 text-left transition hover:border-blue-500/60"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-white">{c.label}</span>
                        <Info size={14} className="text-slate-500" />
                      </div>
                      <p className="text-[11px] text-slate-400">{c.desc}</p>
                      {missing ? (
                        <p className="mt-3 text-xs font-medium text-amber-300">
                          {c.key === "drawing_quality" ? "No Quality Grade This Month" : "No Data"}
                        </p>
                      ) : (
                        <>
                          <p className="mt-3 font-mono text-2xl font-extrabold text-white">{Number(score).toFixed(0)}<span className="text-xs font-normal text-slate-400">/100</span></p>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                            <div className={`h-full rounded-full ${barTone(Number(score))}`} style={{ width: `${Math.min(100, Number(score))}%` }} />
                          </div>
                          <p className="mt-2 text-[11px] text-slate-400">Weight: {weight}% · Click for details</p>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              <Card title="Tips to Improve" subtitle="Based on your scores this month">
                <div className="space-y-2 p-5 text-sm text-slate-300">
                  {suggestions.map((tip, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 rounded-xl bg-[#0D172A] p-3">
                      <Lightbulb size={16} className="mt-0.5 shrink-0 text-amber-400" />
                      <span>{tip}</span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          ) : (
            <Card title="12-Month Performance History" subtitle="Click any month to view its breakdown">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-700/70 bg-[#0D172A] text-xs uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Month</th>
                      <th className="px-4 py-3">Attendance</th>
                      <th className="px-4 py-3">On-time</th>
                      <th className="px-4 py-3">Tasks</th>
                      <th className="px-4 py-3">Quality</th>
                      <th className="px-4 py-3">Ownership</th>
                      <th className="px-4 py-3">Overall</th>
                      <th className="px-4 py-3">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {history.map((h) => (
                      <tr key={h.id} onClick={() => { setSelectedMonth(h.reporting_month); setTab("overview"); }} className="cursor-pointer hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-semibold text-white">{h.reporting_month.slice(0, 7)}</td>
                        <td className="px-4 py-3 font-mono text-slate-300">{h.attendance_score ?? "—"}</td>
                        <td className="px-4 py-3 font-mono text-slate-300">{h.ontime_score ?? "—"}</td>
                        <td className="px-4 py-3 font-mono text-slate-300">{h.task_delivery_score ?? "—"}</td>
                        <td className="px-4 py-3 font-mono text-slate-300">{h.drawing_quality_score ?? "—"}</td>
                        <td className="px-4 py-3 font-mono text-slate-300">{h.ownership_score ?? "—"}</td>
                        <td className="px-4 py-3 font-mono font-bold text-white">{h.overall_kpi ?? "—"}</td>
                        <td className="px-4 py-3">{h.rating ? <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${KPI_RATING_STYLE[h.rating] || ""}`}>{h.rating}</span> : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {openComponent && (
        <Modal
          title={`${openComponent.replace("_", " ").toUpperCase()} Details`}
          subtitle={`Month: ${activeRow?.reporting_month?.slice(0, 7)}`}
          onClose={() => setOpenComponent(null)}
        >
          {selectedDetail ? (
            <div className="space-y-4">
              <p className="rounded-xl bg-[#0D172A] p-3 text-xs text-blue-200">{selectedDetail.formula_explanation}</p>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(selectedDetail.raw_metrics || {}).map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-slate-800 bg-[#0D172A] p-3">
                    <p className="text-[11px] uppercase text-slate-400">{k.replace(/_/g, " ")}</p>
                    <p className="mt-1 font-mono text-base font-bold text-white">{v == null ? "—" : String(v)}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : <p className="text-sm text-slate-400">No calculation details available.</p>}
        </Modal>
      )}
    </Page>
  );
}
