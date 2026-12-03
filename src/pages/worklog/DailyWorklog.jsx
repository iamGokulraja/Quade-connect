import { useState } from "react";
import { ClipboardList, Users } from "lucide-react";

import PulsePanel from "../../components/worklog/PulsePanel";
import TeamSubmissions from "../../components/worklog/TeamSubmissions";
import WorklogSheet from "../../components/worklog/WorklogSheet";
import { istDate, useMyPlan } from "../../hooks/worklog";
import { useMe } from "../../hooks/queries";
import { Loading, Page, inputCls } from "../../components/ui";

// Employee: plan + pulse -> Team Lead.  Team Lead: own plan + pulse -> Project Manager, plus the team's submissions.
// Project Manager: reviews the Team Leads' submissions only.
export default function DailyWorklog() {
  const { data: me } = useMe();
  const today = istDate();
  const [picked, setTab] = useState(null);
  const [day, setDay] = useState(today);
  if (!me) return <Loading />;
  const canWrite = me.role !== "project_manager";
  const tab = !canWrite ? "team" : picked || "mine";
  const isManager = me.role !== "employee";
  const teamLabel = me.role === "project_manager" ? "Team Lead Worklogs & Pulses" : "My Team's Worklogs & Pulses";
  const tabCls = (on) => `inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${on ? "bg-blue-600 text-white" : "bg-[#17243D] text-slate-300 hover:bg-slate-700"}`;

  return (
    <Page eyebrow={new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} title="Daily Worklog" subtitle={canWrite ? "Plan your day (8:30 AM – 5:30 PM), then send a 10-second pulse at the end. Only your direct manager can see it." : "Morning plans and 10-second pulses from your reporting Team Leads."}
      actions={isManager && <input type="date" aria-label="Date" className={`${inputCls} !w-auto`} value={day} max={istDate(1)} onChange={(e) => setDay(e.target.value || today)} />}>
      {canWrite && isManager && (
        <div className="mb-5 flex flex-wrap gap-2">
          <button className={tabCls(tab === "mine")} onClick={() => setTab("mine")}><ClipboardList size={15} /> My Worklog</button>
          <button className={tabCls(tab === "team")} onClick={() => setTab("team")}><Users size={15} /> {teamLabel}</button>
        </div>
      )}
      {tab === "team" && isManager ? <TeamSubmissions me={me} date={day} /> : canWrite ? <Mine me={me} /> : null}
    </Page>
  );
}

function Mine({ me }) {
  const today = istDate();
  const [date, setDate] = useState(today);
  const planQ = useMyPlan(me.id, date);
  const plan = planQ.data;
  return (
    <div className="space-y-5">
      <div className="flex gap-2">
        {[[today, "Today"], [istDate(1), "Tomorrow"]].map(([d, l]) => (
          <button key={d} onClick={() => setDate(d)} className={`rounded-full border px-3.5 py-1 text-xs font-semibold ${date === d ? "border-blue-500/60 bg-blue-500/20 text-blue-200" : "border-slate-700 text-slate-400 hover:text-white"}`}>{l}</button>
        ))}
      </div>
      {planQ.isLoading ? <Loading /> : planQ.error ? (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">Worklog is not set up in the database yet. Run QUADE_CONNECT_MASTER_MIGRATION.sql, then reload. ({planQ.error.message})</p>
      ) : (
        <>
          <WorklogSheet key={`${date}:${plan?.id || "new"}:${plan?.updated_at || ""}`} me={me} date={date} plan={plan} isToday={date === today} />
          {plan?.status === "submitted" && date === today && <PulsePanel key={`${plan.id}:${plan.pulse_sent_at || ""}`} me={me} date={date} plan={plan} />}
        </>
      )}
    </div>
  );
}
