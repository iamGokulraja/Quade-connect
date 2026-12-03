import { FileCheck2 } from "lucide-react";
import { overviewById, useClientOverview, useClientRequests } from "../../hooks/client";
import { fmtDate } from "../../lib/utils";
import { Card, Empty, ErrorBox, Loading, Page } from "../../components/ui";

// Approved drawings across all of the client's projects (names and revisions only; files stay with the team).
export default function Files() {
  const reqQ = useClientRequests();
  const liveQ = useClientOverview();
  const names = Object.fromEntries((reqQ.data || []).map((r) => [r.id, r.name]));
  const rows = (liveQ.data || []).flatMap((o) => (o.recent || []).map((f) => ({ ...f, project: names[o.request_id] || "Project", total: o.drawings_approved })));
  rows.sort((a, b) => (b.at || "").localeCompare(a.at || ""));
  return (
    <Page eyebrow="Client workspace" title="Approved Files" subtitle="Drawings our quality team has approved for your projects.">
      <ErrorBox error={liveQ.error} />
      {liveQ.isLoading ? <Loading /> : rows.length === 0 ? (
        <Card><Empty icon={FileCheck2} title="No approved files yet" text="When a drawing passes quality review it appears here." /></Card>
      ) : (
        <Card>
          <ul className="divide-y divide-slate-700/60">
            {rows.map((f) => (
              <li key={f.project + f.name + f.at} className="flex flex-wrap items-center gap-3 p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-300"><FileCheck2 size={18} /></span>
                <span className="min-w-0 flex-1"><span className="block truncate font-medium text-white">{f.name}</span><span className="block truncate text-xs text-slate-400">{f.project}</span></span>
                {f.revision && <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-xs font-semibold text-sky-300">{f.revision}</span>}
                <span className="text-xs text-slate-500">{f.at ? fmtDate(f.at) : ""}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
