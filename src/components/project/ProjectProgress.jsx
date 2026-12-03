import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, PartyPopper } from "lucide-react";

import { supabase } from "../../lib/supabaseClient";
import { Field, Modal, btnGhost, btnPrimary, inputCls } from "../ui";
import toast from "../../lib/toast";

// Automatic progress: finished tasks + QC-approved PDFs, computed by the database (project_progress).
export function useProjectProgress(projectId) {
  return useQuery({
    queryKey: ["project-progress", projectId],
    enabled: !!projectId,
    staleTime: 20 * 1000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("project_progress", { p_project: projectId });
      if (error) throw error;
      return data;
    },
  });
}

export function ProgressBar({ projectId }) {
  const { data } = useProjectProgress(projectId);
  if (!data) return null;
  const pct = Math.max(0, Math.min(100, Number(data.percent) || 0));
  const done = pct === 100 && (data.tasks_total + data.pdfs_total) > 0;
  return (
    <div className="min-w-[14rem] flex-1">
      <p className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-500">
        <span>Progress</span>
        <span className="font-bold text-white">{pct}%</span>
      </p>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full transition-all ${done ? "bg-emerald-500" : "bg-blue-500"}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-[11px] text-slate-500">{data.tasks_done}/{data.tasks_total} tasks · {data.pdfs_approved}/{data.pdfs_total} drawings approved</p>
      {done && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-emerald-400"><PartyPopper size={13} /> Everything is done. The Project Manager can close this project.</p>}
    </div>
  );
}

// Admin / PM: copy drawing folders, boards and the task checklist from an earlier project.
export function CloneButton({ project, projects }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const options = projects.filter((p) => p.id !== project.id);
  if (!options.length) return null;

  const run = async (e) => {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.rpc("clone_project_structure", { p_source: source, p_target: project.id });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Copied ${data.drawing_folders} folder(s), ${data.boards} board(s), ${data.tasks} task(s).`);
    ["qc-drawings", "boards", "groups", "tasks", "project-progress", "board-columns"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
    setOpen(false); setSource("");
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className={btnGhost}><Copy size={15} /> Copy from a past project</button>
      {open && (
        <Modal title="Copy from a past project" subtitle={`Into ${project.name}`} onClose={() => setOpen(false)}
          footer={<><button type="button" className={btnGhost} onClick={() => setOpen(false)}>Cancel</button><button type="submit" form="pw-clone" className={btnPrimary} disabled={!source || busy}>{busy ? "Copying…" : "Copy"}</button></>}>
          <form id="pw-clone" onSubmit={run} className="space-y-3">
            <Field label="Copy from">
              <select className={inputCls} value={source} onChange={(e) => setSource(e.target.value)} required>
                <option value="" disabled>Choose a project</option>
                {options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <p className="text-xs text-slate-400">Copies the drawing folders, and the boards and task checklist of teams working on both projects. Tasks start as pending with no assignee or dates. Nothing in the old project changes.</p>
          </form>
        </Modal>
      )}
    </>
  );
}
