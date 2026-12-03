import { AlertTriangle, CheckCircle2, Clock, FileText, MessageSquare, RotateCcw } from "lucide-react";
import { REVISION_STATUS_LABEL, REVISION_STATUS_STYLE, QC_GRADE_STYLE } from "../../lib/qcFormula";
import { personName } from "../../hooks/queries";

const when = (iso) => (iso ? `${new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}, ${new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "");
const DOT = { rework_requested: "bg-red-500", approved: "bg-emerald-500", reviewed: "bg-sky-500", rework_submitted: "bg-amber-400", re_review: "bg-amber-400" };
const ICON = { rework_requested: RotateCcw, approved: CheckCircle2 };

// The rework / version history of ONE PDF: Rev-A1 -> QC feedback -> Rev-A2 -> ...
// `showGrade` is false for employees (they see QC's comments and status, not the PDF grade).
export default function RevisionTimeline({ revisions, reviewByRev, peopleMap = {}, selectedId, onSelect, showGrade = false }) {
  const list = [...revisions].sort((a, b) => b.revision_number - a.revision_number);   // newest first
  if (!list.length) return <p className="text-xs text-slate-500">No revisions yet.</p>;
  return (
    <ol className="relative space-y-3 border-l border-slate-700/80 pl-5">
      {list.map((r) => {
        const rv = reviewByRev.get(r.id);
        const decided = rv && rv.status !== "draft";
        const Icon = ICON[r.review_status] || (decided ? FileText : Clock);
        const active = r.id === selectedId;
        const Row = onSelect ? "button" : "div";
        return (
          <li key={r.id} className="relative">
            <span className={`absolute -left-[1.62rem] top-3 grid h-3.5 w-3.5 place-items-center rounded-full ring-4 ring-[#111C32] ${DOT[r.review_status] || "bg-slate-500"}`} />
            <Row type={onSelect ? "button" : undefined} onClick={onSelect ? () => onSelect(r) : undefined}
              className={`block w-full rounded-xl border p-3 text-left ${active ? "border-blue-500/60 bg-blue-600/10" : r.review_status === "rework_requested" ? "border-red-500/30 bg-red-500/[0.06]" : "border-slate-700/70 bg-[#0D172A]"} ${onSelect ? "transition hover:border-slate-500" : ""}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Icon size={14} className={r.review_status === "rework_requested" ? "text-red-400" : r.review_status === "approved" ? "text-emerald-400" : "text-slate-400"} />
                <span className="text-sm font-bold text-blue-300">{r.revision_code}</span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${REVISION_STATUS_STYLE[r.review_status] || ""}`}>{REVISION_STATUS_LABEL[r.review_status] || r.review_status}</span>
                {showGrade && decided && <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${QC_GRADE_STYLE[rv.quality_grade] || ""}`}>{rv.quality_grade}</span>}
                <span className="ml-auto text-[11px] text-slate-500">{when(r.submitted_at || r.created_at)}</span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {r.page_count} page{r.page_count === 1 ? "" : "s"} · uploaded by {personName(peopleMap, r.submitted_by)}
                {showGrade && decided && <> · <span className="font-mono">{rv.basic_errors} basic / {rv.critical_errors} critical · density {Number(rv.error_density).toFixed(2)}</span></>}
              </p>
              {r.rework_notes && <p className="mt-2 flex gap-1.5 rounded-lg bg-slate-800/60 px-2.5 py-1.5 text-xs text-slate-300"><MessageSquare size={12} className="mt-0.5 shrink-0 text-slate-500" /><span><strong className="text-slate-400">Engineer note:</strong> {r.rework_notes}</span></p>}
              {decided && rv.remarks && (
                <p className={`mt-2 flex gap-1.5 rounded-lg px-2.5 py-1.5 text-xs ${r.review_status === "rework_requested" ? "bg-red-500/10 text-red-100" : "bg-slate-800/60 text-slate-300"}`}>
                  {r.review_status === "rework_requested" ? <AlertTriangle size={12} className="mt-0.5 shrink-0 text-red-400" /> : <MessageSquare size={12} className="mt-0.5 shrink-0 text-slate-500" />}
                  <span className="whitespace-pre-wrap"><strong>QC:</strong> {rv.remarks}</span>
                </p>
              )}
            </Row>
          </li>
        );
      })}
    </ol>
  );
}
