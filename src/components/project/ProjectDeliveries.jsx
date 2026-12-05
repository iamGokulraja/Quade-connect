import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock3, ExternalLink, FolderCheck, LoaderCircle, MessageSquareWarning, Send, ShieldCheck } from "lucide-react";

import { supabase } from "../../lib/supabaseClient";
import { Modal, btnGhost, btnPrimary, inputCls } from "../ui";
import toast from "../../lib/toast";

const STATUS = {
  submitted_to_pm: ["With Project Manager", "border-sky-500/30 bg-sky-500/10 text-sky-200"],
  pm_rework_requested: ["Returned to Team Lead", "border-amber-500/30 bg-amber-500/10 text-amber-200"],
  client_rework_requested: ["Client requested changes", "border-orange-500/30 bg-orange-500/10 text-orange-200"],
  submitted_to_client: ["Waiting for client review", "border-violet-500/30 bg-violet-500/10 text-violet-200"],
  client_approved: ["Approved by client", "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"],
};

export default function ProjectDeliveries({ projectId, me, drawings = [], allPdfs = [], clientView = false }) {
  const queryClient = useQueryClient();
  const [review, setReview] = useState(null);
  const [note, setNote] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const key = ["project-deliveries", projectId];
  const q = useQuery({
    queryKey: key,
    enabled: !!projectId,
    refetchInterval: 45000,
    queryFn: async () => {
      const { data: deliveries, error } = await supabase.from("project_deliveries").select("*").eq("project_id", projectId).order("updated_at", { ascending: false });
      if (error) throw error;
      const ids = (deliveries || []).map((d) => d.id);
      if (!ids.length) return [];
      const [files, events] = await Promise.all([
        supabase.from("project_delivery_files").select("*").in("delivery_id", ids).eq("is_current", true).order("created_at", { ascending: false }),
        supabase.from("project_delivery_events").select("*").in("delivery_id", ids).order("created_at", { ascending: false }),
      ]);
      if (files.error) throw files.error;
      if (events.error) throw events.error;
      return deliveries.map((d) => ({ ...d, files: (files.data || []).filter((f) => f.delivery_id === d.id), events: (events.data || []).filter((e) => e.delivery_id === d.id) }));
    },
  });

  useEffect(() => {
    const channel = supabase.channel(`project-deliveries:${projectId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "project_deliveries", filter: `project_id=eq.${projectId}` }, () => queryClient.invalidateQueries({ queryKey: key }))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [projectId, queryClient]);

  const byFolder = useMemo(() => new Map((q.data || []).map((d) => [d.drawing_id, d])), [q.data]);
  const isTL = me?.role === "team_lead";
  const isPM = me?.role === "project_manager";
  const visibleFolders = clientView ? (q.data || []) : drawings;
  const runAction = async (drawingId, action, message = "") => {
    setBusyAction(`${drawingId}:${action}`);
    const { error } = await supabase.rpc("project_delivery_transition", { p_project_id: projectId, p_drawing_id: drawingId, p_action: action, p_note: message || null });
    setBusyAction("");
    if (error) return toast.error(error.message);
    toast.success(action.includes("approve") ? "Project folder approved." : action.includes("rework") || action === "send_to_tl" ? "Rework request sent." : action === "submit_to_client" ? "Folder submitted to the client." : "Folder submitted to the Project Manager.");
    setReview(null); setNote("");
    await Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ["work-notifications"] })]);
  };

  if (q.isLoading) return <div className="flex items-center gap-2 p-4 text-xs text-slate-400"><LoaderCircle size={14} className="animate-spin" /> Loading project submissions…</div>;
  if (q.error) return <p className="m-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">Project submissions are unavailable. Apply the project folder delivery migration, then reload.</p>;

  return (
    <section className={clientView ? "mt-4 rounded-xl border border-slate-700/70 bg-[#0D172A] p-4" : "mb-5 rounded-2xl border border-slate-700/70 bg-[#0D172A] p-4 sm:p-5"}>
      <div className="mb-3 flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-500/10 text-blue-300"><FolderCheck size={18} /></span>
        <div className="min-w-0 flex-1"><h3 className="font-semibold text-white">{clientView ? "Submitted project folders" : "Folder delivery & review"}</h3><p className="mt-0.5 text-xs text-slate-400">{clientView ? "Review the PDFs submitted by the project team." : "QC approved PDFs move from Team Lead to Project Manager, then to the client."}</p></div>
      </div>
      {visibleFolders.length === 0 ? <p className="rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-400">{clientView ? "The team has not submitted any folders for review yet." : "Create a drawing folder and add PDFs to begin."}</p> : (
        <div className="space-y-3">
          {visibleFolders.map((item) => {
            const drawing = clientView ? null : item;
            const delivery = clientView ? item : byFolder.get(drawing.id);
            const filesInFolder = allPdfs.filter((p) => p.drawing_id === drawing?.id);
            const ready = filesInFolder.length > 0 && filesInFolder.every((p) => p.latest_status === "approved");
            const needsTl = delivery?.status === "pm_rework_requested" || delivery?.status === "client_rework_requested";
            const waitingPm = delivery?.status === "submitted_to_pm";
            const waitingClient = delivery?.status === "submitted_to_client";
            const clientCanSeeFiles = !clientView || ["submitted_to_client", "client_rework_requested", "client_approved"].includes(delivery?.status);
            const status = delivery ? STATUS[delivery.status] : null;
            const activeAction = busyAction.startsWith(`${drawing?.id || delivery?.drawing_id}:`);
            return (
              <article key={delivery?.id || drawing.id} className="rounded-xl border border-slate-700/70 bg-[#111C32] p-3.5 sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><h4 className="truncate text-sm font-semibold text-white">{drawing?.name || delivery?.folder_name || "Project folder"}</h4>
                    {!clientView && <p className="mt-1 text-xs text-slate-400">{filesInFolder.length} PDF{filesInFolder.length === 1 ? "" : "s"}{filesInFolder.length > 0 && ` · ${filesInFolder.filter((p) => p.latest_status === "approved").length} QC approved`}</p>}
                  </div>
                  {status ? <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${status[1]}`}>{status[0]}</span> : <span className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] text-slate-400">Not submitted</span>}
                </div>

                {delivery && <div className="mt-3 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500"><span className="inline-flex items-center gap-1"><Clock3 size={12} /> Updated {new Date(delivery.updated_at).toLocaleString()}</span>{clientCanSeeFiles && <span>{delivery.files.length} PDF{delivery.files.length === 1 ? "" : "s"} in this delivery</span>}</div>
                  {clientCanSeeFiles ? <ul className="divide-y divide-slate-700/50 rounded-lg border border-slate-700/60 bg-[#0D172A]">
                    {delivery.files.map((f) => <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"><span className="min-w-0 truncate text-slate-200"><span className="font-medium">{f.file_name}</span><span className="ml-2 text-slate-500">{f.revision_code} · {f.page_count} pages</span></span><OpenDeliveredPdf path={f.storage_path} /></li>)}
                  </ul> : <p className="rounded-lg border border-slate-700/60 bg-[#0D172A] px-3 py-2 text-xs text-slate-400">The team is reviewing this folder. The PDFs will be available when the Project Manager submits them for your review.</p>}
                  {delivery.events?.filter((e) => e.note).slice(0, 2).map((e) => <p key={e.id} className="flex gap-1.5 text-xs text-amber-200"><MessageSquareWarning size={13} className="mt-0.5 shrink-0" />{e.note}</p>)}
                </div>}

                <div className="mt-3 flex flex-wrap gap-2">
                  {!clientView && isTL && (!delivery || needsTl) && <button disabled={!ready || !!busyAction} onClick={() => runAction(drawing.id, delivery ? "resubmit_to_pm" : "submit_to_pm")} className={`${btnPrimary} !px-3 !py-2 text-xs disabled:cursor-not-allowed disabled:opacity-45`} title={!ready ? "All PDFs must pass QC first" : "Submit this folder to the PM"}><Send size={13} /> {activeAction ? "Submitting…" : needsTl ? "Resubmit to PM" : "Submit folder to PM"}</button>}
                  {!clientView && isTL && !ready && !delivery && <span className="self-center text-[11px] text-slate-500">QC approval is required for every PDF before submission.</span>}
                  {!clientView && isPM && (waitingPm || delivery?.status === "client_rework_requested") && <>
                    <button disabled={!!busyAction} onClick={() => setReview({ drawingId: drawing.id, action: "pm_rework", title: "Return folder to Team Lead" })} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/10"><MessageSquareWarning size={13} /> Send back to TL</button>
                    <button disabled={!!busyAction} onClick={() => runAction(drawing.id, "submit_to_client")} className={`${btnPrimary} !px-3 !py-2 text-xs`}><Send size={13} /> {activeAction ? "Submitting…" : "Submit to client"}</button>
                  </>}
                  {clientView && waitingClient && <>
                    <button disabled={!!busyAction} onClick={() => setReview({ drawingId: delivery.drawing_id, action: "client_rework", title: "Request changes" })} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/10"><MessageSquareWarning size={13} /> Request changes</button>
                    <button disabled={!!busyAction} onClick={() => setReview({ drawingId: delivery.drawing_id, action: "client_approve", title: "Approve project folder" })} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"><ShieldCheck size={13} /> Approve folder</button>
                  </>}
                  {delivery?.status === "client_approved" && <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300"><CheckCircle2 size={14} /> Client approved</span>}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {review && <Modal title={review.title} subtitle="Your note will be added to the project review history and sent with a notification." onClose={() => setReview(null)} footer={<><button className={btnGhost} onClick={() => setReview(null)}>Cancel</button><button className={review.action === "client_approve" ? "inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500" : btnPrimary} disabled={!!busyAction} onClick={() => runAction(review.drawingId, review.action, note)}>{review.action === "client_approve" ? "Confirm approval" : "Send review"}</button></>}>
        <label className="mb-1.5 block text-sm font-medium text-slate-200">Review note {review.action === "client_approve" ? "(optional)" : "(recommended)"}</label><textarea autoFocus rows={4} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder={review.action === "client_approve" ? "Optional note for the project team" : "Describe the changes needed"} />
      </Modal>}
    </section>
  );
}

function OpenDeliveredPdf({ path }) {
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    const { data, error } = await supabase.storage.from("qc-pdfs").createSignedUrl(path, 300);
    setBusy(false);
    if (error || !data?.signedUrl) return toast.error(error?.message || "Could not open this PDF.");
    window.open(data.signedUrl, "_blank", "noopener");
  };
  return <button type="button" disabled={busy} onClick={open} className="inline-flex shrink-0 items-center gap-1 text-blue-300 hover:text-white disabled:opacity-50"><ExternalLink size={13} />{busy ? "Opening…" : "Open PDF"}</button>;
}
