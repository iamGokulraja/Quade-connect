import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Lock, Pencil, Trash2, X } from "lucide-react";

import toast from "../../lib/toast";
import { fmtMomentDate } from "../../lib/moments";
import { deleteMoment, useMomentsRefresh } from "../../hooks/moments";
import MediaThumb from "./MediaThumb";
import { CATEGORY_PILL, sortedMedia } from "./MomentTile";

// Post-style viewer: photos / videos with arrows and dots on one side, the story and actions on the other.
export default function MomentViewer({ moment, onEdit, onClose }) {
  const refresh = useMomentsRefresh();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState(0);
  const media = sortedMedia(moment);
  const cur = media[Math.min(at, media.length - 1)];
  const go = (d) => setAt((i) => (i + d + media.length) % media.length);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && media.length > 1) go(1);
      else if (e.key === "ArrowLeft" && media.length > 1) go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async () => {
    setBusy(true);
    try { await deleteMoment(moment); await refresh(); toast.success("Moment deleted."); onClose(); }
    catch (e) { toast.error(e.message || "Could not delete."); setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 md:p-8" onClick={onClose}>
      <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"><X size={20} /></button>
      <div className={`flex max-h-full w-full overflow-hidden rounded-2xl bg-[#111C32] shadow-2xl ${cur ? "max-w-5xl flex-col md:flex-row" : "max-w-lg flex-col"}`} onClick={(e) => e.stopPropagation()}>
        {cur && (
          <div className="relative flex min-h-[16rem] flex-1 items-center justify-center bg-black md:min-h-[32rem]">
            <MediaThumb key={cur.id} path={cur.storage_path} type={cur.media_type} name={cur.file_name} full className="max-h-[70vh] w-full" />
            {media.length > 1 && (
              <>
                <button onClick={() => go(-1)} aria-label="Previous" className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white hover:bg-black/75"><ChevronLeft size={20} /></button>
                <button onClick={() => go(1)} aria-label="Next" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white hover:bg-black/75"><ChevronRight size={20} /></button>
                <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
                  {media.map((m, i) => <button key={m.id} onClick={() => setAt(i)} aria-label={`Photo ${i + 1}`} className={`h-1.5 rounded-full transition-all ${i === at ? "w-5 bg-white" : "w-1.5 bg-white/50"}`} />)}
                </div>
              </>
            )}
          </div>
        )}
        <div className="flex w-full flex-col md:w-80">
          <div className="border-b border-slate-700/70 p-5">
            <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold ${CATEGORY_PILL[moment.category] || ""}`}>{moment.category}</span>
            <p className="mt-2 text-xs text-slate-400">{fmtMomentDate(moment.moment_date)}</p>
          </div>
          <div className="min-h-[5rem] flex-1 overflow-y-auto p-5">
            {moment.caption ? <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-200">{moment.caption}</p> : <p className="text-sm text-slate-500">No caption.</p>}
          </div>
          <div className="space-y-3 border-t border-slate-700/70 p-4">
            <p className="flex items-center gap-1.5 text-xs text-slate-500"><Lock size={12} /> Only you can see this</p>
            {confirm ? (
              <div className="flex items-center gap-2">
                <span className="mr-auto text-xs text-slate-300">Delete this moment and its files?</span>
                <button className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800" onClick={() => setConfirm(false)} disabled={busy}>Keep</button>
                <button className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50" onClick={remove} disabled={busy}>{busy ? "Deleting…" : "Delete"}</button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button onClick={() => onEdit(moment)} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-600 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"><Pencil size={14} /> Edit</button>
                <button onClick={() => setConfirm(true)} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-red-500/40 py-2 text-sm font-medium text-red-300 hover:bg-red-500/10"><Trash2 size={14} /> Delete</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
