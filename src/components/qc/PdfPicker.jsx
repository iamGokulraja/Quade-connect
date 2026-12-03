import { useMemo, useState } from "react";
import { ChevronRight, FileText, FolderKanban, FolderOpen, Layers, RotateCcw } from "lucide-react";
import { Empty } from "../ui";
import { personName } from "../../hooks/queries";
import { REVISION_STATUS_LABEL, REVISION_STATUS_STYLE } from "../../lib/qcFormula";

const WAITING = ["pending", "in_progress", "rework_submitted", "re_review"];
const FILTERS = [["all", "All"], ["waiting", "Waiting for QC"], ["rework", "Sent for rework"], ["approved", "Approved"]];
const bucket = (status) => (WAITING.includes(status) ? "waiting" : status === "rework_requested" ? "rework" : status === "approved" ? "approved" : "other");

// QC chooses what to open the same way an engineer keeps it: Project -> Folder -> PDF.
export default function PdfPicker({ projects, drawings, pdfs, revisions, peopleMap, projectId, folderId, onProject, onFolder, onOpen }) {
  const [filter, setFilter] = useState("all");
  const project = projects.find((p) => p.id === projectId) || null;
  const folder = folderId === "all" ? { id: "all", name: "All PDFs" } : drawings.find((d) => d.id === folderId) || null;

  const stats = (list) => ({
    total: list.length,
    waiting: list.filter((p) => bucket(p.latest_status) === "waiting").length,
    rework: list.filter((p) => bucket(p.latest_status) === "rework").length,
    approved: list.filter((p) => bucket(p.latest_status) === "approved").length,
  });
  const latestRev = (pdfId) => revisions.filter((r) => r.pdf_id === pdfId).sort((x, y) => y.revision_number - x.revision_number)[0];

  const projectPdfs = useMemo(() => pdfs.filter((p) => p.project_id === projectId), [pdfs, projectId]);
  const folders = useMemo(() => drawings.filter((d) => d.project_id === projectId).sort((a, b) => a.name.localeCompare(b.name)), [drawings, projectId]);
  const folderPdfs = useMemo(() => projectPdfs.filter((p) => folderId === "all" || p.drawing_id === folderId), [projectPdfs, folderId]);
  const shown = folderPdfs.filter((p) => filter === "all" || bucket(p.latest_status) === filter);
  const counts = stats(folderPdfs);

  const crumbs = [
    { t: "All projects", on: () => onProject("") },
    ...(project ? [{ t: project.name, on: () => onFolder("") }] : []),
    ...(folder ? [{ t: folder.name }] : []),
  ];

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap items-center gap-1 text-sm text-slate-400" aria-label="Where you are">
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight size={14} />}
            {c.on && i < crumbs.length - 1 ? <button onClick={c.on} className="hover:text-blue-300">{c.t}</button> : <span className="font-semibold text-white">{c.t}</span>}
          </span>
        ))}
      </nav>

      {!project && (
        projects.length === 0 ? <Empty icon={FolderKanban} title="No projects yet" text="Projects appear here once they are created." /> : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => {
              const s = stats(pdfs.filter((x) => x.project_id === p.id));
              return (
                <button key={p.id} onClick={() => onProject(p.id)} className="group rounded-2xl border border-slate-700/70 bg-[#111C32] p-5 text-left transition hover:-translate-y-0.5 hover:border-blue-500/60">
                  <div className="flex items-start justify-between gap-2">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-500/15 text-blue-300"><FolderKanban size={21} /></span>
                    {s.waiting > 0 && <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">{s.waiting} waiting</span>}
                  </div>
                  <h3 className="mt-3 truncate text-base font-bold text-white">{p.name}</h3>
                  <p className="text-xs text-slate-400">PM: {personName(peopleMap, p.project_manager_id)}</p>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <Mini label="PDFs" value={s.total} /><Mini label="Rework" value={s.rework} tone="text-red-300" /><Mini label="Approved" value={s.approved} tone="text-emerald-300" />
                  </div>
                </button>
              );
            })}
          </div>
        )
      )}

      {project && !folder && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          <FolderTile all name="All PDFs" s={stats(projectPdfs)} onClick={() => onFolder("all")} />
          {folders.map((d) => <FolderTile key={d.id} name={d.name} s={stats(projectPdfs.filter((p) => p.drawing_id === d.id))} onClick={() => onFolder(d.id)} />)}
          {folders.length === 0 && <p className="col-span-full text-sm text-slate-500">No folders in this project yet — the CAD engineers create them when they send PDFs.</p>}
        </div>
      )}

      {project && folder && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter PDFs">
            {FILTERS.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${filter === k ? "border-blue-500/50 bg-blue-500/20 text-blue-200" : "border-slate-700 text-slate-400 hover:text-white"}`}>
                {label}<span className="rounded-full bg-black/30 px-1.5 text-[10px]">{k === "all" ? counts.total : counts[k]}</span>
              </button>
            ))}
          </div>
          {shown.length === 0 ? <Empty icon={FileText} title="No PDFs here" text="Try another filter, or pick a different folder." /> : (
            <ul className="space-y-2.5">
              {shown.map((p) => {
                const rev = latestRev(p.id);
                const revCount = revisions.filter((r) => r.pdf_id === p.id).length;
                return (
                  <li key={p.id}>
                    <button disabled={!rev} onClick={() => rev && onOpen(rev.id)} className="flex w-full flex-wrap items-center gap-3 rounded-2xl border border-slate-700/70 bg-[#111C32] px-4 py-3 text-left transition hover:border-blue-500/60 disabled:opacity-60">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-500/15 text-blue-300"><FileText size={19} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-white">{p.file_name}</span>
                        <span className="block truncate text-xs text-slate-400">
                          {drawings.find((d) => d.id === p.drawing_id)?.name || "Folder"} · {rev?.page_count ?? "—"} pages · {revCount} revision{revCount === 1 ? "" : "s"} · by {personName(peopleMap, rev?.assigned_engineer_id || p.assigned_engineer_id)}
                        </span>
                      </span>
                      {p.latest_revision_code && <span className="rounded-md bg-blue-500/15 px-2 py-0.5 text-xs font-semibold text-blue-300">{p.latest_revision_code}</span>}
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${REVISION_STATUS_STYLE[p.latest_status] || "border-slate-600 text-slate-300"}`}>{REVISION_STATUS_LABEL[p.latest_status] || "Pending QC"}</span>
                      <ChevronRight size={17} className="text-slate-500" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const Mini = ({ label, value, tone = "text-white" }) => <div className="rounded-lg bg-[#0D172A] py-1.5"><p className="text-slate-500">{label}</p><p className={`text-base font-bold ${tone}`}>{value}</p></div>;

function FolderTile({ name, s, onClick, all }) {
  const pct = s.total ? Math.round((s.approved / s.total) * 100) : 0;
  return (
    <button onClick={onClick} className="rounded-2xl border border-slate-700/70 bg-[#111C32] p-3.5 text-left transition hover:-translate-y-0.5 hover:border-blue-500/60">
      <div className="flex items-start justify-between gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-800 text-amber-300">{all ? <Layers size={17} /> : <FolderOpen size={17} />}</span>
        <span className="flex gap-1">
          {s.waiting > 0 && <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">{s.waiting} waiting</span>}
          {s.rework > 0 && <span className="inline-flex items-center gap-0.5 rounded-full bg-red-500/25 px-2 py-0.5 text-[10px] font-bold text-red-300"><RotateCcw size={9} />{s.rework}</span>}
        </span>
      </div>
      <p className="mt-3 truncate text-sm font-semibold text-white">{name}</p>
      <p className="text-xs text-slate-400">{s.total} PDF{s.total === 1 ? "" : "s"}{s.total ? ` · ${s.approved} approved` : ""}</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
    </button>
  );
}
