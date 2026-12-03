import { useMemo, useState } from "react";
import { Copy, Plus, Send, Trash2 } from "lucide-react";

import { useProjects } from "../../hooks/queries";
import { useCarryForward, useMyOpenTasks, usePreviousPlan, useWorklogMutations } from "../../hooks/worklog";
import { Badge, Card, inputCls } from "../ui";
import toast from "../../lib/toast";
import { PRIORITIES, blank, buildDay, fromServer, toServer } from "./constants";

const cell = `${inputCls} !py-1.5 !text-sm`;
const PRIO_BORDER = { urgent: "border-l-red-500", high: "border-l-orange-400", normal: "border-l-blue-500", low: "border-l-slate-500" };
const PRIO_BAR = { urgent: "bg-red-500", high: "bg-orange-400", normal: "bg-blue-500", low: "bg-slate-500" };
const DAY_START = 8 * 60 + 30, DAY_END = 17 * 60 + 30;
const toMin = (t) => { if (!t) return null; const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const hrs = (m) => `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;

// Planned hours, task count and a 8:30-5:30 timeline of the day
function DaySummary({ rows }) {
  const done = rows.map((r) => ({ ...r, a: toMin(r.start), b: toMin(r.end) })).filter((r) => r.a !== null && r.b !== null && r.b > r.a);
  const work = done.filter((r) => !r.is_break);
  const workMin = work.reduce((n, r) => n + (r.b - r.a), 0);
  const breakMin = done.filter((r) => r.is_break).reduce((n, r) => n + (r.b - r.a), 0);
  const span = DAY_END - DAY_START;
  return (
    <div className="mb-4 rounded-xl border border-slate-700/70 bg-[#0D172A] p-3.5">
      <div className="grid grid-cols-3 gap-3 text-center">
        <div><p className="text-xl font-bold text-white">{hrs(workMin) || "0h"}</p><p className="text-[11px] uppercase tracking-wider text-slate-500">Planned work</p></div>
        <div><p className="text-xl font-bold text-white">{work.length}</p><p className="text-[11px] uppercase tracking-wider text-slate-500">Tasks</p></div>
        <div><p className="text-xl font-bold text-white">{hrs(breakMin) || "0h"}</p><p className="text-[11px] uppercase tracking-wider text-slate-500">Break</p></div>
      </div>
      <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-slate-800" aria-hidden>
        {done.map((r) => {
          const left = Math.max(0, ((r.a - DAY_START) / span) * 100);
          const width = Math.max(0, Math.min(100 - left, ((r.b - Math.max(r.a, DAY_START)) / span) * 100));
          return <div key={r.key} className={`absolute top-0 h-full ${r.is_break ? "bg-slate-600" : PRIO_BAR[r.priority] || "bg-blue-500"}`} style={{ left: `${left}%`, width: `${width}%` }} title={`${r.task_name || "Slot"} ${r.start}–${r.end}`} />;
        })}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-500"><span>8:30 AM</span><span>12:30 PM</span><span>5:30 PM</span></div>
    </div>
  );
}

// Spreadsheet-style planner for one day. Employees send it to their Team Lead, Team Leads to their Project Manager.
export default function WorklogSheet({ me, date, plan, isToday }) {
  const projects = (useProjects().data || []).filter((p) => !["completed", "cancelled"].includes(p.status));
  const tasks = useMyOpenTasks(me.id).data || [];
  const previous = usePreviousPlan(me.id).data;
  const carryQ = useCarryForward(!plan);
  const { savePlan } = useWorklogMutations();
  const locked = !!plan?.pulse_sent_at;
  const boss = me.role === "team_lead" ? "Project Manager" : "Team Lead";

  const [rows, setRows] = useState(() => (plan ? fromServer(plan.rows) : null));
  // first render for a new day: standard slots + yesterday's unfinished tasks (once the carry-forward answer is in)
  const [seeded, setSeeded] = useState(!!plan);
  if (!seeded && !carryQ.isLoading) { setRows(buildDay(carryQ.data || [])); setSeeded(true); }
  const list = rows || [];
  const set = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const carriedCount = list.filter((r) => r.carried).length;
  const taskOptions = useMemo(() => tasks, [tasks]);

  const addRow = () => {
    const last = list[list.length - 1];
    setRows([...list, blank({ start: last?.end || "08:30", end: "" })]);
  };
  const copyYesterday = () => {
    if (!previous?.rows?.length) return toast.error("There is no earlier worklog to copy yet.");
    setRows(previous.rows.map((r) => blank({ ...fromServer([r])[0], carried: false })));
    toast.success(`Copied the layout of ${new Date(previous.plan_date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}.`);
  };

  const save = async (submit) => {
    try {
      await savePlan.mutateAsync({ date, rows: toServer(list), submit });
      toast.success(submit ? `Plan sent to your ${boss}.` : "Draft saved.");
    } catch (e) { toast.error(e.message); }
  };

  if (!rows) return <p className="p-6 text-sm text-slate-400">Preparing your day…</p>;

  return (
    <Card
      title={`${isToday ? "Today's plan" : "Tomorrow's plan"} · 8:30 AM – 5:30 PM`}
      subtitle={locked ? "Your pulse is sent, so this day is closed." : `Split your day into slots. “Save & Submit Plan” sends it to your ${boss}.`}
      actions={plan ? <Badge status={plan.pulse_sent_at ? "completed" : plan.status === "submitted" ? "in_progress" : "pending"} label={plan.pulse_sent_at ? "Day closed" : plan.status === "submitted" ? "Plan sent" : "Draft"} /> : <Badge status="pending" label="Not sent" />}
    >
      <div className="p-4 sm:p-5">
        {carriedCount > 0 && !plan && (
          <p className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {carriedCount} unfinished task{carriedCount > 1 ? "s" : ""} from your last pulse {carriedCount > 1 ? "are" : "is"} already at the top of the sheet.
          </p>
        )}

        <DaySummary rows={list} />

        <div className="hidden grid-cols-[17rem_11rem_1fr_1fr_7rem_1fr_2rem] gap-2 px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 lg:grid">
          <span>Time slot</span><span>Project</span><span>Task</span><span>Target / output</span><span>Priority</span><span>Notes</span><span />
        </div>

        <div className="space-y-2">
          {list.map((r) => {
            const opts = taskOptions.filter((t) => !r.project_id || t.project_id === r.project_id);
            return (
              <div key={r.key} className={`grid grid-cols-2 items-center gap-2 rounded-xl border border-l-4 p-2.5 lg:grid-cols-[17rem_11rem_1fr_1fr_7rem_1fr_2rem] ${r.is_break ? "border-slate-800 border-l-slate-600 bg-slate-800/30" : `border-slate-700/70 bg-[#0D172A] ${PRIO_BORDER[r.priority] || ""}`} ${r.carried ? "ring-1 ring-amber-500/40" : ""}`}>
                <div className="col-span-2 flex items-center gap-1 lg:col-span-1">
                  <input type="time" step="900" aria-label="Start time" className={`${cell} min-w-0 flex-1 !px-2`} value={r.start} disabled={locked} onChange={(e) => set(r.key, { start: e.target.value })} />
                  <span className="text-slate-500">–</span>
                  <input type="time" step="900" aria-label="End time" className={`${cell} min-w-0 flex-1 !px-2`} value={r.end} disabled={locked} onChange={(e) => set(r.key, { end: e.target.value })} />
                </div>
                {r.is_break ? (
                  <>
                    <span className="col-span-2 px-2 text-sm text-slate-400 lg:col-span-5">General / Break — {r.task_name || "Break"}</span>
                  </>
                ) : (
                  <>
                    <select aria-label="Project" className={cell} value={r.project_id} disabled={locked} onChange={(e) => set(r.key, { project_id: e.target.value, task_id: "" })}>
                      <option value="">General</option>
                      {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <div className="col-span-2 lg:col-span-1">
                      <input aria-label="Task name" list={`wl-t-${r.key}`} className={cell} placeholder="Task name" value={r.task_name} disabled={locked}
                        onChange={(e) => { const t = opts.find((x) => x.title === e.target.value); set(r.key, { task_name: e.target.value, task_id: t?.id || "", project_id: r.project_id || t?.project_id || "" }); }} />
                      <datalist id={`wl-t-${r.key}`}>{opts.map((t) => <option key={t.id} value={t.title} />)}</datalist>
                    </div>
                    <input aria-label="Target deliverable" className={`${cell} col-span-2 lg:col-span-1`} placeholder="Expected output" value={r.deliverable} disabled={locked} onChange={(e) => set(r.key, { deliverable: e.target.value })} />
                    <select aria-label="Priority" className={cell} value={r.priority} disabled={locked} onChange={(e) => set(r.key, { priority: e.target.value })}>
                      {PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                    </select>
                    <input aria-label="Notes" className={cell} placeholder="Notes (optional)" value={r.notes} disabled={locked} onChange={(e) => set(r.key, { notes: e.target.value })} />
                  </>
                )}
                {!locked && <button type="button" aria-label="Delete row" onClick={() => setRows(list.filter((x) => x.key !== r.key))} className="justify-self-end rounded-lg p-1.5 text-slate-500 hover:bg-red-500/10 hover:text-red-400"><Trash2 size={15} /></button>}
              </div>
            );
          })}
        </div>

        {!locked && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={addRow} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"><Plus size={14} /> Add row</button>
            <button type="button" onClick={() => setRows([...list, blank({ start: list[list.length - 1]?.end || "12:30", end: "", is_break: true, task_name: "Break" })])} className="rounded-lg px-3 py-1.5 text-sm text-slate-400 hover:text-white">+ Break</button>
            <button type="button" onClick={copyYesterday} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800"><Copy size={14} /> Copy yesterday</button>
            <div className="ml-auto flex gap-2">
              <button type="button" onClick={() => save(false)} disabled={savePlan.isPending} className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50">Save draft</button>
              <button type="button" onClick={() => save(true)} disabled={savePlan.isPending} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"><Send size={14} /> {plan?.status === "submitted" ? "Update plan" : "Save & Submit Plan"}</button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
