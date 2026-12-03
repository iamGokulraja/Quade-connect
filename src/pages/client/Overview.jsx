import { Link } from "react-router-dom";
import { CalendarClock, CheckCircle2, Clock3, FileCheck2, FolderKanban, Plus, Send } from "lucide-react";

import { useMe } from "../../hooks/queries";
import { dueText, daysUntil, overviewById, useClientOverview, useClientRequests } from "../../hooks/client";
import { Badge, Card, Empty, ErrorBox, Loading, Page, StatCard, StatGrid, btnPrimary } from "../../components/ui";

// Client home: where everything stands, what is coming up, and what was approved lately.
export default function Overview() {
  const { data: me } = useMe();
  const reqQ = useClientRequests();
  const liveQ = useClientOverview();
  const requests = reqQ.data || [];
  const live = overviewById(liveQ.data);

  const active = requests.filter((r) => live[r.id] && live[r.id].stage !== "Completed");
  const waiting = requests.filter((r) => r.status === "submitted" || r.status === "under_review");
  const upcoming = requests.filter((r) => r.status !== "rejected" && live[r.id]?.stage !== "Completed" && daysUntil(r.due_date) !== null)
    .sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 5);
  const approved = (liveQ.data || []).flatMap((o) => (o.recent || []).map((f) => ({ ...f, project: requests.find((r) => r.id === o.request_id)?.name })))
    .sort((a, b) => (b.at || "").localeCompare(a.at || "")).slice(0, 6);
  const first = (me?.full_name || "").split(" ")[0];

  return (
    <Page eyebrow="Client workspace" title={first ? `Welcome back, ${first}` : "Overview"} subtitle="Everything about your projects in one place."
      actions={<Link to="/client/new" className={btnPrimary}><Plus size={17} /> New request</Link>}>
      <ErrorBox error={reqQ.error} />
      <StatGrid>
        <StatCard label="Requests" value={requests.length} tone="blue" loading={reqQ.isLoading} />
        <StatCard label="Waiting for review" value={waiting.length} tone="amber" loading={reqQ.isLoading} />
        <StatCard label="In progress" value={active.length} tone="violet" loading={reqQ.isLoading || liveQ.isLoading} />
        <StatCard label="Approved files" value={(liveQ.data || []).reduce((n, o) => n + (o.drawings_approved || 0), 0)} tone="emerald" loading={liveQ.isLoading} />
      </StatGrid>

      {reqQ.isLoading ? <Loading /> : requests.length === 0 ? (
        <Card><Empty icon={FolderKanban} title="No requests yet" text="Submit your first project and our team will review it." /></Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Projects in progress" subtitle="Live progress from the team" actions={<Link to="/client/projects" className="text-xs font-semibold text-sky-400 hover:text-sky-300">All projects</Link>}>
            {active.length === 0 ? <Empty icon={Clock3} title="Nothing in progress yet" text="Accepted projects show their progress here." /> : (
              <ul className="divide-y divide-slate-700/60">
                {active.map((r) => { const o = live[r.id]; return (
                  <li key={r.id} className="p-4">
                    <div className="flex items-center justify-between gap-3"><p className="truncate font-semibold text-white">{r.name}</p><Badge status={r.status} label={o.stage} /></div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500" style={{ width: `${o.percent}%` }} /></div>
                    <p className="mt-1.5 text-xs text-slate-400">{o.percent}% · {o.tasks_done}/{o.tasks_total} tasks · {o.drawings_approved}/{o.drawings_total} drawings approved{o.manager ? ` · PM ${o.manager}` : ""}</p>
                  </li>
                ); })}
              </ul>
            )}
          </Card>

          <Card title="Coming up" subtitle="Nearest due dates">
            {upcoming.length === 0 ? <Empty icon={CalendarClock} title="No due dates" text="Add a due date to a request to see it here." /> : (
              <ul className="divide-y divide-slate-700/60">
                {upcoming.map((r) => { const n = daysUntil(r.due_date); return (
                  <li key={r.id} className="flex items-center justify-between gap-3 p-4">
                    <p className="min-w-0 truncate text-sm font-medium text-white">{r.name}</p>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${n < 0 ? "bg-red-500/15 text-red-300" : n <= 7 ? "bg-amber-500/15 text-amber-300" : "bg-slate-700/60 text-slate-300"}`}>{dueText(r.due_date)}</span>
                  </li>
                ); })}
              </ul>
            )}
          </Card>

          <Card title="Recently approved" subtitle="Latest approved drawings" className="lg:col-span-2" actions={<Link to="/client/files" className="text-xs font-semibold text-sky-400 hover:text-sky-300">All approved files</Link>}>
            {approved.length === 0 ? <Empty icon={FileCheck2} title="Nothing approved yet" text="Approved drawings will be listed here." /> : (
              <ul className="grid gap-px sm:grid-cols-2">
                {approved.map((f) => (
                  <li key={f.name + f.at} className="flex items-center gap-3 p-4">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-emerald-300"><CheckCircle2 size={17} /></span>
                    <span className="min-w-0"><span className="block truncate text-sm font-medium text-white">{f.name}</span><span className="block truncate text-xs text-slate-400">{f.project}{f.revision ? ` · ${f.revision}` : ""}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {waiting.length > 0 && (
            <Card title="Waiting for our review" className="lg:col-span-2">
              <ul className="divide-y divide-slate-700/60">
                {waiting.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 p-4"><span className="flex min-w-0 items-center gap-2 text-sm text-white"><Send size={14} className="shrink-0 text-amber-400" /><span className="truncate">{r.name}</span></span><Badge status={r.status} label={r.status.replace(/_/g, " ")} /></li>)}
              </ul>
            </Card>
          )}
        </div>
      )}
    </Page>
  );
}
