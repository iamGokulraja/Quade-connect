import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";

import { useWorklogMutations } from "../../hooks/worklog";
import { Card } from "../ui";
import toast from "../../lib/toast";
import { ENERGY, REASON_CHIPS, fmt12 } from "./constants";

// Shown right under today's plan. One tap per finished task; a reason only for the unfinished ones.
export default function PulsePanel({ me, date, plan }) {
  const { sendPulse } = useWorklogMutations();
  const work = plan.rows.filter((r) => !r.is_break);
  const sent = !!plan.pulse_sent_at;
  const [done, setDone] = useState({});
  const [why, setWhy] = useState({});
  const [energy, setEnergy] = useState(plan.energy || "");
  const boss = me.role === "team_lead" ? "Project Manager" : "Team Lead";
  const isDone = (r) => (sent ? r.done : !!done[r.id]);
  const missing = work.filter((r) => !isDone(r) && !(why[r.id] || "").trim());
  const open = work.filter((r) => !isDone(r)).length;

  const send = async () => {
    try {
      const res = await sendPulse.mutateAsync({ date, energy, items: work.map((r) => ({ row_id: r.id, done: !!done[r.id], reason: why[r.id] || null })) });
      toast.success(`Pulse sent: ${res.done} done${res.unfinished ? `, ${res.unfinished} carried to tomorrow` : ""}.`);
    } catch (e) { toast.error(e.message); }
  };

  if (!work.length) return null;
  return (
    <Card title="10-second pulse" subtitle={sent ? `Sent to your ${boss}.` : `Tick what you finished. Unfinished tasks move to tomorrow's sheet. Goes to your ${boss}.`}
      actions={sent && <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400"><CheckCircle2 size={14} /> Sent</span>}>
      <div className="space-y-2 p-4 sm:p-5">
        {work.map((r) => {
          const ok = isDone(r);
          return (
            <div key={r.id} className={`rounded-xl border p-3 ${ok ? "border-emerald-500/30 bg-emerald-500/[0.06]" : "border-slate-700/70 bg-[#0D172A]"}`}>
              <label className={`flex items-start gap-3 ${sent ? "" : "cursor-pointer"}`}>
                <input type="checkbox" className="mt-1 h-5 w-5 accent-emerald-500" checked={!!ok} disabled={sent} onChange={(e) => setDone((d) => ({ ...d, [r.id]: e.target.checked }))} />
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-medium ${ok ? "text-slate-300 line-through decoration-emerald-500/60" : "text-white"}`}>{r.task_name}</span>
                  <span className="text-xs text-slate-500">{fmt12(r.start_time)} – {fmt12(r.end_time)}{r.deliverable ? ` · ${r.deliverable}` : ""}</span>
                </span>
              </label>
              {!ok && (
                <div className="mt-2 pl-8">
                  {sent ? <p className="text-xs text-amber-300">Unfinished: {r.not_done_reason}</p> : (
                    <>
                      <input aria-label="Reason" className="w-full rounded-lg border border-amber-500/30 bg-[#0B1120] px-3 py-1.5 text-sm text-white placeholder:text-slate-500" placeholder="Why unfinished? Tap a reason or type" value={why[r.id] || ""} onChange={(e) => setWhy((w) => ({ ...w, [r.id]: e.target.value }))} />
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {REASON_CHIPS.map((c) => <button key={c} type="button" onClick={() => setWhy((w) => ({ ...w, [r.id]: c }))} className="rounded-full border border-slate-600 px-2.5 py-0.5 text-[11px] text-slate-300 hover:border-amber-400 hover:text-amber-200">{c}</button>)}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <span className="text-xs text-slate-500">Day energy</span>
          {ENERGY.map((e) => (
            <button key={e.key} type="button" disabled={sent} onClick={() => setEnergy(energy === e.key ? "" : e.key)}
              className={`rounded-full border px-3 py-1 text-xs ${energy === e.key ? "border-blue-400 bg-blue-500/20 text-white" : "border-slate-700 text-slate-400 hover:text-white"}`}>{e.emoji} {e.label}</button>
          ))}
          {!sent && (
            <button type="button" onClick={send} disabled={sendPulse.isPending || missing.length > 0}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
              <Send size={14} /> Send 10-Sec Pulse
            </button>
          )}
        </div>
        {!sent && open > 0 && missing.length > 0 && <p className="text-[11px] text-slate-500">Add a quick reason for each unticked task to send.</p>}
        {sent && plan.ack_at && <p className="rounded-lg bg-blue-500/10 p-2.5 text-xs text-blue-200">Your manager saw this{plan.ack_comment ? `: “${plan.ack_comment}”` : "."}</p>}
      </div>
    </Card>
  );
}
