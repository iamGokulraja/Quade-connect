import { useState } from "react";
import { CheckCircle2, MessageSquare } from "lucide-react";

import { personName, usePeople } from "../../hooks/queries";
import { useMyReports, useTeamPlans, useWorklogMutations } from "../../hooks/worklog";
import { Card, Empty, Loading, inputCls } from "../ui";
import toast from "../../lib/toast";
import { ENERGY, PRIORITIES, fmt12 } from "./constants";

const prioCls = Object.fromEntries(PRIORITIES.map((p) => [p.key, p.cls]));

// Manager view: what my direct reports planned (morning sheet) and how the day went (10-second pulse).
// The database only returns rows of people who report to me, so nothing else can ever show up here.
export default function TeamSubmissions({ me, date }) {
  const { map: peopleMap = {} } = usePeople();
  const plansQ = useTeamPlans(me, date);
  const reportsQ = useMyReports(me);
  const plans = plansQ.data || [];
  const submitted = new Set(plans.map((p) => p.user_id));
  const waiting = (reportsQ.data || []).filter((id) => !submitted.has(id));
  const label = me.role === "project_manager" ? "Team Leads" : "team";

  if (plansQ.isLoading) return <Loading text="Loading submissions..." />;
  if (plansQ.error) return <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">Worklogs are not set up yet. Run the latest SQL, then reload. ({plansQ.error.message})</p>;

  return (
    <div className="space-y-4">
      {plans.length === 0 && <Card><Empty icon={MessageSquare} title="Nothing submitted yet" text={`Plans and pulses from your ${label} appear here the moment they send them.`} /></Card>}
      {plans.filter((p) => p.status === "submitted").map((p) => <PlanCard key={p.id} plan={p} name={personName(peopleMap, p.user_id)} />)}
      {waiting.length > 0 && (
        <p className="rounded-xl border border-slate-700/70 bg-[#111C32] p-3 text-xs text-slate-400">
          <strong className="text-slate-300">Not submitted yet:</strong> {waiting.map((id) => personName(peopleMap, id)).join(", ")}
        </p>
      )}
    </div>
  );
}

function PlanCard({ plan, name }) {
  const { acknowledge } = useWorklogMutations();
  const [text, setText] = useState("");
  const work = plan.rows.filter((r) => !r.is_break);
  const doneN = work.filter((r) => r.done).length;
  const open = plan.pulse_sent_at ? work.filter((r) => !r.done) : [];
  const energy = ENERGY.find((e) => e.key === plan.energy);

  const ack = async () => {
    try { await acknowledge.mutateAsync({ plan: plan.id, comment: text.trim() || null }); setText(""); toast.success("Sent."); }
    catch (e) { toast.error(e.message); }
  };

  return (
    <Card title={name} subtitle={`Plan sent ${new Date(plan.submitted_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · ${work.length} task${work.length === 1 ? "" : "s"}`}
      actions={plan.pulse_sent_at
        ? <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${open.length ? "text-amber-300" : "text-emerald-400"}`}><CheckCircle2 size={14} /> Pulse: {doneN}/{work.length} done {energy ? `· ${energy.emoji} ${energy.label}` : ""}</span>
        : <span className="text-xs text-slate-500">Pulse not sent yet</span>}>
      <div className="space-y-3 p-4 sm:p-5">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="pb-2 pr-3">Time</th><th className="pb-2 pr-3">Task</th><th className="pb-2 pr-3">Deliverable</th><th className="pb-2 pr-3">Priority</th>{plan.pulse_sent_at && <th className="pb-2">Result</th>}</tr></thead>
            <tbody>
              {plan.rows.map((r) => (
                <tr key={r.id} className={`border-t border-slate-800 ${r.is_break ? "text-slate-500" : "text-slate-200"} ${plan.pulse_sent_at && !r.is_break && !r.done ? "bg-amber-500/[0.06]" : ""}`}>
                  <td className="whitespace-nowrap py-1.5 pr-3 text-xs">{fmt12(r.start_time)} – {fmt12(r.end_time)}</td>
                  <td className="py-1.5 pr-3">{r.task_name}{r.carried_over && <span className="ml-2 rounded bg-blue-500/15 px-1.5 text-[10px] text-blue-300">carried</span>}</td>
                  <td className="py-1.5 pr-3 text-slate-400">{r.deliverable || "—"}</td>
                  <td className={`py-1.5 pr-3 text-xs font-semibold capitalize ${prioCls[r.priority]}`}>{r.is_break ? "" : r.priority}</td>
                  {plan.pulse_sent_at && <td className="py-1.5 text-xs">{r.is_break ? "" : r.done ? <span className="text-emerald-400">Done</span> : <span className="text-amber-300">Open: {r.not_done_reason}</span>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {plan.ack_at ? (
          <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">You acknowledged{plan.ack_comment ? `: “${plan.ack_comment}”` : "."}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <input className={`${inputCls} min-w-[12rem] flex-1 !py-1.5 text-sm`} maxLength={200} placeholder="One-line comment (optional)" value={text} onChange={(e) => setText(e.target.value)} />
            <button onClick={ack} disabled={acknowledge.isPending} className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700">Acknowledge</button>
          </div>
        )}
      </div>
    </Card>
  );
}
