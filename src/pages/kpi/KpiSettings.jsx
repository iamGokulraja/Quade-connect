import { useEffect, useMemo, useState } from "react";
import { Save, RotateCcw, Calculator, CalendarPlus, Trash2, ShieldAlert, Scale, Award, ListChecks, CalendarDays, History, Wand2 } from "lucide-react";
import { Page, Card, Loading, inputCls, btnPrimary, btnGhost } from "../../components/ui";
import { useMe, usePeople, personName } from "../../hooks/queries";
import { useActiveKpiSettings, useKpiHolidays, useKpiMutations } from "../../hooks/kpi";
import { calculateKpiComposite, KPI_RATING_STYLE } from "../../lib/qcFormula";
import toast from "../../lib/toast";

const TABS = [
  { key: "weights", label: "Score weights", icon: Scale },
  { key: "ratings", label: "Ratings & grades", icon: Award },
  { key: "rules", label: "Rules", icon: ListChecks },
  { key: "holidays", label: "Holidays", icon: CalendarDays },
  { key: "history", label: "History", icon: History },
];
const PARTS = [
  { k: "att", label: "Attendance", hint: "Days present vs. working days", color: "bg-sky-500" },
  { k: "ont", label: "On-time", hint: "Check-ins before the late cutoff", color: "bg-cyan-400" },
  { k: "tsk", label: "Task delivery", hint: "Tasks finished by their due date", color: "bg-emerald-500" },
  { k: "qul", label: "Drawing QC", hint: "Average QC grade of drawings", color: "bg-amber-400" },
  { k: "own", label: "Ownership", hint: "Updates, blockers raised, follow-through", color: "bg-fuchsia-500" },
];

function Num({ label, value, onChange, step = "1", min, max, suffix }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-400">{label}</span>
      <span className="flex items-center rounded-lg border border-slate-700 bg-[#0D172A] focus-within:border-blue-500">
        <input type="number" step={step} min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-transparent px-3 py-2 text-sm text-white outline-none" />
        {suffix && <span className="pr-3 text-xs text-slate-500">{suffix}</span>}
      </span>
    </label>
  );
}

function Toggle({ checked, onChange, title, text }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-start gap-3 rounded-xl border border-slate-700/70 bg-[#0D172A] p-3.5 text-left hover:border-slate-500">
      <span className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition ${checked ? "bg-emerald-500" : "bg-slate-700"}`}><span className={`h-4 w-4 rounded-full bg-white transition ${checked ? "translate-x-4" : ""}`} /></span>
      <span><span className="block text-sm font-semibold text-white">{title}</span><span className="text-xs text-slate-400">{text}</span></span>
    </button>
  );
}

export default function KpiSettings() {
  const { data: me } = useMe();
  const { data: peopleList = [], map: peopleMap = {} } = usePeople();
  const { active, data: versions = [], isLoading } = useActiveKpiSettings();
  const { data: holidays = [] } = useKpiHolidays();
  const { saveSettings, restoreSettings, addHoliday, deleteHoliday } = useKpiMutations();

  const [wAtt, setWAtt] = useState("15");
  const [wOnt, setWOnt] = useState("10");
  const [wTsk, setWTsk] = useState("30");
  const [wQul, setWQul] = useState("25");
  const [wOwn, setWOwn] = useState("20");
  const [lateCutoff, setLateCutoff] = useState("08:30");
  const [gradeMap, setGradeMap] = useState({ "A+": "100", A: "90", B: "75", C: "55", D: "35" });
  const [ratings, setRatings] = useState({ outstanding_min: "90", excellent_min: "80", good_min: "70", needs_improvement_min: "60" });
  const [priorityW, setPriorityW] = useState({ low: "1", medium: "2", high: "3", urgent: "4" });
  const [lateRules, setLateRules] = useState({ days_1_2: "0.75", days_3_5: "0.5", days_over_5: "0.25" });
  const [extBlockerExcl, setExtBlockerExcl] = useState(true);
  const [minDays, setMinDays] = useState("3");
  const [minTasks, setMinTasks] = useState("1");
  const [partialMonth, setPartialMonth] = useState(true);
  const [missingMode, setMissingMode] = useState("redistribute");
  const [reason, setReason] = useState("");
  const [tab, setTab] = useState("weights");

  // Holiday form
  const [holDate, setHolDate] = useState("");
  const [holName, setHolName] = useState("");

  // Live preview
  const [pScores, setPScores] = useState({ attendance: "95", ontime: "90", task_delivery: "84", drawing_quality: "90", ownership: "88" });

  useEffect(() => {
    if (!active) return;
    setWAtt(String(active.attendance_weight ?? 15));
    setWOnt(String(active.ontime_weight ?? 10));
    setWTsk(String(active.task_delivery_weight ?? 30));
    setWQul(String(active.drawing_quality_weight ?? 25));
    setWOwn(String(active.ownership_weight ?? 20));
    setLateCutoff(active.late_cutoff || "08:30");
    const gm = active.grade_score_map || { "A+": 100, A: 90, B: 75, C: 55, D: 35 };
    setGradeMap({ "A+": String(gm["A+"]), A: String(gm.A), B: String(gm.B), C: String(gm.C), D: String(gm.D) });
    const rt = active.rating_thresholds || { outstanding_min: 90, excellent_min: 80, good_min: 70, needs_improvement_min: 60 };
    setRatings({
      outstanding_min: String(rt.outstanding_min),
      excellent_min: String(rt.excellent_min),
      good_min: String(rt.good_min),
      needs_improvement_min: String(rt.needs_improvement_min),
    });
    const pw = active.task_priority_weights || { low: 1, medium: 2, high: 3, urgent: 4 };
    setPriorityW({ low: String(pw.low), medium: String(pw.medium), high: String(pw.high), urgent: String(pw.urgent) });
    const lr = active.late_task_rules || { days_1_2: 0.75, days_3_5: 0.5, days_over_5: 0.25 };
    setLateRules({ days_1_2: String(lr.days_1_2), days_3_5: String(lr.days_3_5), days_over_5: String(lr.days_over_5) });
    setExtBlockerExcl(active.external_blocker_excluded !== false);
    setMinDays(String(active.min_expected_days ?? 3));
    setMinTasks(String(active.min_tasks_required ?? 1));
    setPartialMonth(active.partial_month_enabled !== false);
    setMissingMode(active.missing_component_mode || "redistribute");
  }, [active?.id]);

  const weightSum = Number(wAtt || 0) + Number(wOnt || 0) + Number(wTsk || 0) + Number(wQul || 0) + Number(wOwn || 0);
  const weightsValid = Math.abs(weightSum - 100) < 0.001;

  const preview = useMemo(() => {
    const scores = Object.fromEntries(
      Object.entries(pScores).map(([k, v]) => [k, v === "" ? null : Number(v)])
    );
    return calculateKpiComposite(
      scores,
      { attendance: Number(wAtt), ontime: Number(wOnt), task_delivery: Number(wTsk), drawing_quality: Number(wQul), ownership: Number(wOwn) },
      missingMode,
      {
        outstanding_min: Number(ratings.outstanding_min),
        excellent_min: Number(ratings.excellent_min),
        good_min: Number(ratings.good_min),
        needs_improvement_min: Number(ratings.needs_improvement_min),
      }
    );
  }, [pScores, wAtt, wOnt, wTsk, wQul, wOwn, missingMode, ratings]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!weightsValid) {
      toast.error(`KPI component weights must total exactly 100 (currently ${weightSum}).`);
      return;
    }
    if (!reason.trim()) {
      toast.error("Provide a reason for the audit log.");
      return;
    }
    try {
      await saveSettings.mutateAsync({
        attendance_weight: Number(wAtt),
        ontime_weight: Number(wOnt),
        task_delivery_weight: Number(wTsk),
        drawing_quality_weight: Number(wQul),
        ownership_weight: Number(wOwn),
        late_cutoff: lateCutoff,
        grade_score_map: { "A+": Number(gradeMap["A+"]), A: Number(gradeMap.A), B: Number(gradeMap.B), C: Number(gradeMap.C), D: Number(gradeMap.D) },
        rating_thresholds: {
          outstanding_min: Number(ratings.outstanding_min),
          excellent_min: Number(ratings.excellent_min),
          good_min: Number(ratings.good_min),
          needs_improvement_min: Number(ratings.needs_improvement_min),
        },
        task_priority_weights: { low: Number(priorityW.low), medium: Number(priorityW.medium), high: Number(priorityW.high), urgent: Number(priorityW.urgent) },
        late_task_rules: { days_1_2: Number(lateRules.days_1_2), days_3_5: Number(lateRules.days_3_5), days_over_5: Number(lateRules.days_over_5) },
        external_blocker_excluded: extBlockerExcl,
        min_expected_days: Number(minDays),
        min_tasks_required: Number(minTasks),
        partial_month_enabled: partialMonth,
        missing_component_mode: missingMode,
        change_reason: reason.trim(),
      });
      toast.success("New KPI settings version activated. Locked historical months remain unchanged.");
      setReason("");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleAddHoliday = async (e) => {
    e.preventDefault();
    if (!holDate || !holName.trim()) return;
    try {
      await addHoliday.mutateAsync({ holiday_date: holDate, name: holName.trim(), created_by: me?.id });
      toast.success("Holiday added.");
      setHolDate(""); setHolName("");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const W = { att: [wAtt, setWAtt], ont: [wOnt, setWOnt], tsk: [wTsk, setWTsk], qul: [wQul, setWQul], own: [wOwn, setWOwn] };
  const balance = () => {
    const vals = PARTS.map((p) => Number(W[p.k][0]) || 0);
    const sum = vals.reduce((a, b) => a + b, 0);
    if (!sum) return;
    const scaled = vals.map((v) => Math.round((v * 100) / sum));
    const diff = 100 - scaled.reduce((a, b) => a + b, 0);
    scaled[scaled.indexOf(Math.max(...scaled))] += diff;
    PARTS.forEach((p, n) => W[p.k][1](String(scaled[n])));
  };
  const setRt = (k) => (v) => setRatings((p) => ({ ...p, [k]: v }));
  const setGr = (k) => (v) => setGradeMap((p) => ({ ...p, [k]: v }));
  const setPw = (k) => (v) => setPriorityW((p) => ({ ...p, [k]: v }));
  const setLr = (k) => (v) => setLateRules((p) => ({ ...p, [k]: v }));
  const editing = ["weights", "ratings", "rules"].includes(tab);

  return (
    <Page
      eyebrow="KPI Administration"
      title="KPI Settings"
      subtitle="Decide how each person's monthly KPI is calculated. Changes apply from the next calculation; locked past months never change."
    >
      {isLoading ? <Loading /> : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-5 xl:col-span-8">
            <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-700/70 bg-[#0D172A] p-1" role="tablist">
              {TABS.map((t) => (
                <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === t.key ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
                  <t.icon size={15} /> {t.label}
                </button>
              ))}
            </div>

            {tab === "weights" && (
              <Card title={`How the score is made · formula v${active?.version_number || 1}`} subtitle="Give each part a share. The shares must add up to 100.">
                <div className="space-y-5 p-5">
                  <div>
                    <div className="flex h-4 overflow-hidden rounded-full bg-slate-800" aria-hidden>
                      {PARTS.map((p) => <div key={p.k} className={`${p.color} transition-all`} style={{ width: `${Math.min(100, Math.max(0, Number(W[p.k][0]) || 0))}%` }} />)}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className={`font-bold ${weightsValid ? "text-emerald-400" : "text-red-400"}`}>Total {weightSum}% {weightsValid ? "✓" : `(${weightSum < 100 ? `${100 - weightSum} short` : `${weightSum - 100} over`})`}</span>
                      {!weightsValid && <button type="button" onClick={balance} className="inline-flex items-center gap-1 rounded-md border border-blue-500/40 px-2.5 py-1 font-semibold text-blue-300 hover:bg-blue-500/10"><Wand2 size={12} /> Balance to 100</button>}
                    </div>
                  </div>
                  <div className="space-y-3">
                    {PARTS.map((p) => (
                      <div key={p.k} className="grid grid-cols-[1fr_5.5rem] items-center gap-4 rounded-xl border border-slate-700/60 bg-[#0D172A] p-3.5 sm:grid-cols-[12rem_1fr_5.5rem]">
                        <div className="col-span-2 flex items-center gap-2.5 sm:col-span-1">
                          <span className={`h-3 w-3 rounded-full ${p.color}`} />
                          <div><p className="text-sm font-semibold text-white">{p.label}</p><p className="text-[11px] text-slate-500">{p.hint}</p></div>
                        </div>
                        <input type="range" min="0" max="100" step="1" aria-label={`${p.label} weight`} value={W[p.k][0] || 0} onChange={(e) => W[p.k][1](e.target.value)} className="w-full accent-blue-500" />
                        <Num label="" value={W[p.k][0]} onChange={W[p.k][1]} min="0" max="100" suffix="%" />
                      </div>
                    ))}
                  </div>
                  {!weightsValid && <p className="flex items-center gap-1.5 text-xs text-red-400"><ShieldAlert size={14} /> The weights must total exactly 100 before you can save.</p>}
                </div>
              </Card>
            )}

            {tab === "ratings" && (
              <>
                <Card title="Rating bands" subtitle="The minimum score for each rating. Below the last band is shown as Low.">
                  <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
                    <Num label="Outstanding from" value={ratings.outstanding_min} onChange={setRt("outstanding_min")} min="0" max="100" suffix="pts" />
                    <Num label="Excellent from" value={ratings.excellent_min} onChange={setRt("excellent_min")} min="0" max="100" suffix="pts" />
                    <Num label="Good from" value={ratings.good_min} onChange={setRt("good_min")} min="0" max="100" suffix="pts" />
                    <Num label="Needs improvement from" value={ratings.needs_improvement_min} onChange={setRt("needs_improvement_min")} min="0" max="100" suffix="pts" />
                  </div>
                </Card>
                <Card title="QC grade to points" subtitle="How many points each drawing grade is worth.">
                  <div className="grid grid-cols-5 gap-3 p-5">
                    {["A+", "A", "B", "C", "D"].map((g) => <Num key={g} label={`Grade ${g}`} value={gradeMap[g]} onChange={setGr(g)} min="0" max="100" suffix="pts" />)}
                  </div>
                </Card>
              </>
            )}

            {tab === "rules" && (
              <>
                <Card title="Attendance rules">
                  <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-3">
                    <label className="block"><span className="mb-1 block text-xs font-medium text-slate-400">Late after (India time)</span><input type="time" className={inputCls} value={lateCutoff} onChange={(e) => setLateCutoff(e.target.value)} /></label>
                    <Num label="Minimum working days in a month" value={minDays} onChange={setMinDays} min="1" suffix="days" />
                    <Num label="Minimum tasks needed" value={minTasks} onChange={setMinTasks} min="0" suffix="tasks" />
                  </div>
                </Card>
                <Card title="Task importance" subtitle="Urgent tasks count more than low-priority ones.">
                  <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
                    <Num label="Low" value={priorityW.low} onChange={setPw("low")} step="0.5" suffix="×" />
                    <Num label="Normal" value={priorityW.medium} onChange={setPw("medium")} step="0.5" suffix="×" />
                    <Num label="High" value={priorityW.high} onChange={setPw("high")} step="0.5" suffix="×" />
                    <Num label="Urgent" value={priorityW.urgent} onChange={setPw("urgent")} step="0.5" suffix="×" />
                  </div>
                </Card>
                <Card title="Late tasks keep part of their credit" subtitle="1 means full credit, 0 means none.">
                  <div className="grid grid-cols-3 gap-3 p-5">
                    <Num label="1–2 days late" value={lateRules.days_1_2} onChange={setLr("days_1_2")} step="0.05" min="0" max="1" />
                    <Num label="3–5 days late" value={lateRules.days_3_5} onChange={setLr("days_3_5")} step="0.05" min="0" max="1" />
                    <Num label="More than 5 days" value={lateRules.days_over_5} onChange={setLr("days_over_5")} step="0.05" min="0" max="1" />
                  </div>
                </Card>
                <Card title="When data is missing">
                  <div className="space-y-3 p-5">
                    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
                      {[["redistribute", "Share the weight", "Skip the missing part and spread its weight over the others (recommended)."], ["zero", "Count as zero", "A missing part scores 0 points."]].map(([v, t, d]) => (
                        <button key={v} type="button" role="radio" aria-checked={missingMode === v} onClick={() => setMissingMode(v)} className={`rounded-xl border p-3.5 text-left ${missingMode === v ? "border-blue-500 bg-blue-600/15" : "border-slate-700 bg-[#0D172A] hover:border-slate-500"}`}>
                          <span className="block text-sm font-semibold text-white">{t}</span><span className="text-xs text-slate-400">{d}</span>
                        </button>
                      ))}
                    </div>
                    <Toggle checked={extBlockerExcl} onChange={setExtBlockerExcl} title="Do not penalise approved external blockers" text="Tasks held up by a client or another outside party do not lower the score." />
                    <Toggle checked={partialMonth} onChange={setPartialMonth} title="Pro-rate part months" text="New joiners and long leave are scored on the days they were expected to work." />
                  </div>
                </Card>
              </>
            )}

            {tab === "holidays" && (
              <Card title={`Company holidays (${holidays.length})`} subtitle="Not counted as working days.">
                <div className="space-y-3 p-5">
                  <form onSubmit={handleAddHoliday} className="grid gap-2 sm:grid-cols-[11rem_1fr_auto]">
                    <input type="date" required className={inputCls} value={holDate} onChange={(e) => setHolDate(e.target.value)} />
                    <input required placeholder="Holiday name, e.g. Diwali" className={inputCls} value={holName} onChange={(e) => setHolName(e.target.value)} />
                    <button type="submit" className={btnPrimary}><CalendarPlus size={15} /> Add</button>
                  </form>
                  <div className="max-h-96 space-y-1.5 overflow-y-auto text-sm">
                    {holidays.length === 0 && <p className="py-6 text-center text-xs text-slate-500">No holidays added yet.</p>}
                    {holidays.map((h) => (
                      <div key={h.holiday_date} className="flex items-center justify-between rounded-lg bg-[#0D172A] px-3 py-2.5">
                        <span className="text-slate-200"><span className="mr-3 font-mono text-xs text-slate-400">{h.holiday_date}</span>{h.name}</span>
                        <button aria-label={`Remove ${h.name}`} onClick={() => deleteHoliday.mutate(h.holiday_date)} className="text-red-400 hover:text-red-300"><Trash2 size={15} /></button>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            )}

            {tab === "history" && (
              <Card title={`Version history (${versions.length})`} subtitle="Every save creates a new version. Restore an older one any time.">
                <div className="divide-y divide-slate-800">
                  {versions.map((v) => (
                    <div key={v.id} className="p-4 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">Version {v.version_number} {v.is_active && <span className="ml-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">ACTIVE</span>}</span>
                        {!v.is_active && <button onClick={() => restoreSettings.mutate({ versionId: v.id })} className={btnGhost + " !px-2.5 !py-1 !text-xs"}><RotateCcw size={12} /> Restore</button>}
                      </div>
                      <p className="mt-1 text-xs text-slate-400">Attendance {v.attendance_weight}% · On-time {v.ontime_weight}% · Tasks {v.task_delivery_weight}% · QC {v.drawing_quality_weight}% · Ownership {v.ownership_weight}% · Late after {v.late_cutoff}</p>
                      {v.change_reason && <p className="mt-1 text-slate-300">“{v.change_reason}”</p>}
                      <p className="mt-1 text-[11px] text-slate-500">{personName(peopleMap, v.created_by)} · {new Date(v.created_at).toLocaleDateString("en-IN")}</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {editing && (
              <form onSubmit={handleSave} className="sticky bottom-3 z-10 flex flex-wrap items-end gap-3 rounded-2xl border border-blue-500/30 bg-[#111C32]/95 p-4 shadow-xl backdrop-blur">
                <label className="block min-w-[14rem] flex-1">
                  <span className="mb-1 block text-xs font-medium text-slate-400">Why are you changing this? (saved in the audit log)</span>
                  <input className={inputCls} required placeholder="e.g. Quality matters more this year" value={reason} onChange={(e) => setReason(e.target.value)} />
                </label>
                <button type="submit" disabled={!weightsValid || saveSettings.isPending} className={`${btnPrimary} h-[42px]`}><Save size={15} /> {saveSettings.isPending ? "Saving..." : "Save settings"}</button>
                {!weightsValid && <p className="basis-full text-xs text-red-400">Weights total {weightSum}%. Open "Score weights" and fix it first.</p>}
              </form>
            )}
          </div>

          <aside className="xl:col-span-4">
            <div className="space-y-4 xl:sticky xl:top-4">
              <Card title="Try it" subtitle="Type sample scores to see the result. Leave one empty to test a missing part.">
                <div className="space-y-3 p-5">
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(pScores).map(([k, v]) => (
                      <Num key={k} label={k === "ontime" ? "On-time" : k.replace("_", " ").replace(/^./, (c) => c.toUpperCase())} value={v} onChange={(x) => setPScores((p) => ({ ...p, [k]: x }))} min="0" max="100" />
                    ))}
                  </div>
                  <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4 text-center">
                    <p className="flex items-center justify-center gap-1.5 text-xs text-blue-200"><Calculator size={14} /> Result with your current settings</p>
                    <p className="mt-1 font-mono text-4xl font-extrabold text-white">{preview.overallKpi ?? "—"}</p>
                    {preview.rating && <span className={`mt-2 inline-block rounded-full border px-3 py-0.5 text-xs font-bold ${KPI_RATING_STYLE[preview.rating] || ""}`}>{preview.rating}</span>}
                  </div>
                </div>
              </Card>
            </div>
          </aside>
        </div>
      )}
    </Page>
  );
}
