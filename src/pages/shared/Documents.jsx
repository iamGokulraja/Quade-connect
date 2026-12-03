import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ChevronRight, Search, Download, Eye, FileText, Folder, FolderPlus, ShieldCheck, Trash2, Upload } from "lucide-react";

import { supabase } from "../../lib/supabaseClient";
import toast from "../../lib/toast";
import { fmtDate } from "../../lib/utils";
import { personName, useMe, useWorkData } from "../../hooks/queries";
import { Card, Empty, ErrorBox, Field, Loading, Modal, Page, btnGhost, btnPrimary, inputCls } from "../../components/ui";

const BUCKET = "documents";
const MAX_MB = 100;
const th = "px-5 py-3";
const head = "bg-[#17243D]/70 text-xs uppercase tracking-wider text-slate-400";
const fmtSize = (n) => (n == null ? "—" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const kind = (f) => {
  const n = (f.file_name || "").toLowerCase();
  if (n.endsWith(".pdf")) return "PDF";
  if (/\.(png|jpe?g|gif|webp|bmp|svg)$/.test(n)) return "Image";
  if (/\.(xlsx?|csv)$/.test(n)) return "Excel";
  if (/\.(docx?|rtf|txt)$/.test(n)) return "Word / Text";
  if (/\.(dwg|dxf)$/.test(n)) return "CAD";
  return (n.split(".").pop() || "File").toUpperCase();
};
const safe = (n) => n.replace(/[^\w.\-]+/g, "_");

const SECTIONS = [
  { key: "library", title: "QUADE Library", text: "Shared company folders. Create folders and attach documents.", icon: BookOpen },
  { key: "sop", title: "SOP Discipline", text: "Standard operating procedures and discipline documents.", icon: ShieldCheck },
];

function useFolders() {
  return useQuery({ queryKey: ["doc-folders"], queryFn: async () => {
    const { data, error } = await supabase.from("doc_folders").select("*").order("created_at");
    if (error) throw error; return data || []; } });
}
function useFiles() {
  return useQuery({ queryKey: ["doc-files"], queryFn: async () => {
    const { data, error } = await supabase.from("doc_files").select("*").order("created_at", { ascending: false });
    if (error) throw error; return data || []; } });
}

export default function Documents() {
  const { data: me } = useMe();
  const d = useWorkData();   // only used for uploader names
  const foldersQ = useFolders();
  const filesQ = useFiles();
  const client = useQueryClient();
  const fileInput = useRef(null);

  const [scope, setScope] = useState(null);        // null | library | sop
  const [path, setPath] = useState([]);            // folder ids (library / SOP nesting)
  const [newFolder, setNewFolder] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [drag, setDrag] = useState(false);

  const folders = foldersQ.data || [];
  const folderIds = useMemo(() => new Set(folders.filter((f) => f.scope === "library" || f.scope === "sop").map((f) => f.id)), [folders]);
  const files = useMemo(() => (filesQ.data || []).filter((f) => folderIds.has(f.folder_id)), [filesQ.data, folderIds]);   // only Library + SOP documents
  const current = path.length ? folders.find((f) => f.id === path[path.length - 1]) : null;
  const countIn = (id) => files.filter((f) => f.folder_id === id).length;
  const refresh = () => ["doc-folders", "doc-files", "qc-docs"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const sectionTitle = SECTIONS.find((s) => s.key === scope)?.title;

  const back = (to) => { // to: 'root' | 'scope' | folder index
    if (to === "root") { setScope(null); setPath([]); }
    else if (to === "scope") setPath([]);
    else setPath(path.slice(0, to + 1));
  };

  const childFolders = folders.filter((f) => f.scope === scope && (f.parent_id || null) === (current?.id || null));

  const canUploadHere = !!current;
  const canMakeFolder = !!scope;

  const createFolder = async () => {
    const name = folderName.trim(); if (!name) return;
    setBusy(true);
    const row = { scope, parent_id: current?.id || null, name };
    const { error } = await supabase.from("doc_folders").insert(row);
    setBusy(false);
    if (error) return toast.error(/duplicate/i.test(error.message) ? "A folder with that name already exists here." : error.message);
    toast.success(`Created "${name}".`); setNewFolder(false); setFolderName(""); refresh();
  };

  const upload = async (list) => {
    const picked = Array.from(list || []); if (!picked.length || !current) return;
    setBusy(true); let ok = 0;
    for (const f of picked) {
      if (f.size > MAX_MB * 1048576) { toast.error(`${f.name} is larger than ${MAX_MB} MB.`); continue; }
      const file_path = `${scope}/${current.id}/${crypto.randomUUID()}-${safe(f.name)}`;
      const up = await supabase.storage.from(BUCKET).upload(file_path, f, { contentType: f.type || undefined });
      if (up.error) { toast.error(`${f.name}: ${up.error.message}`); continue; }
      const { error } = await supabase.from("doc_files").insert({ folder_id: current.id, file_name: f.name, file_path, mime_type: f.type || null, size_bytes: f.size });
      if (error) { await supabase.storage.from(BUCKET).remove([file_path]); toast.error(`${f.name}: ${error.message}`); continue; }
      ok++;
    }
    setBusy(false); if (fileInput.current) fileInput.current.value = "";
    if (ok) { toast.success(`${ok} file${ok > 1 ? "s" : ""} uploaded.`); refresh(); }
  };

  const open = async (f, download) => {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(f.file_path, 300, download ? { download: f.file_name } : undefined);
    if (error) return toast.error(error.message);
    if (download) { const a = document.createElement("a"); a.href = data.signedUrl; a.download = f.file_name; a.click(); }
    else window.open(data.signedUrl, "_blank", "noopener");
  };

  const remove = async (f) => {
    if (!window.confirm(`Delete "${f.file_name}"?`)) return;
    const { error } = await supabase.from("doc_files").delete().eq("id", f.id);
    if (error) return toast.error(error.message);
    await supabase.storage.from(BUCKET).remove([f.file_path]); toast.success("File deleted."); refresh();
  };
  const removeFolder = async (f) => {
    if (!window.confirm(`Delete folder "${f.name}" and every file inside it?`)) return;
    const inside = files.filter((x) => x.folder_id === f.id).map((x) => x.file_path);
    const { error } = await supabase.from("doc_folders").delete().eq("id", f.id);
    if (error) return toast.error(error.message);
    if (inside.length) await supabase.storage.from(BUCKET).remove(inside);
    toast.success("Folder deleted."); refresh();
  };

  const loading = foldersQ.isLoading || filesQ.isLoading;
  const crumbs = [
    { t: "Documents", on: () => back("root") },
    ...(scope ? [{ t: sectionTitle, on: () => back("scope") }] : []),
    ...path.map((id, i) => ({ t: folders.find((f) => f.id === id)?.name || "Folder", on: () => back(i) })),
  ];
  const canDeleteFolder = (f) => !f.is_default && (f.created_by === me?.id || me?.role === "admin");

  const folderCard = (f, onOpen, sub) => (
    <div key={f.id} className="group relative rounded-2xl border border-slate-700/70 bg-[#111C32] p-5 transition hover:border-blue-500/50">
      <button onClick={onOpen} className="flex w-full items-center gap-4 text-left">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-blue-500/10 text-blue-400"><Folder size={22} /></span>
        <span className="min-w-0"><span className="block truncate font-semibold text-white">{f.name}</span><span className="block text-xs text-slate-400">{sub}</span></span>
        <ChevronRight size={18} className="ml-auto text-slate-500" />
      </button>
      {canDeleteFolder(f) && <button onClick={() => removeFolder(f)} aria-label="Delete folder" className="absolute right-2 top-2 hidden rounded p-1 text-slate-500 hover:text-red-400 group-hover:block"><Trash2 size={14} /></button>}
    </div>
  );

  return (
    <Page eyebrow="Workspace" title="Documents" subtitle="The QUADE Library and SOP Discipline — internal team only.">
      <ErrorBox error={foldersQ.error || filesQ.error} />
      <nav className="mb-5 flex flex-wrap items-center gap-1 text-sm text-slate-400">
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight size={14} />}
            <button onClick={c.on} className={i === crumbs.length - 1 ? "font-semibold text-white" : "hover:text-blue-300"}>{c.t}</button>
          </span>
        ))}
      </nav>

      {loading ? <Loading /> : !scope ? (
        <div className="space-y-6">
        <div className="relative max-w-xl">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search every document by name..." className={`${inputCls} !pl-9`} aria-label="Search documents" />
        </div>
        {(() => {
          const term = q.trim().toLowerCase();
          const list = term ? files.filter((f) => f.file_name.toLowerCase().includes(term)).slice(0, 60) : files.slice(0, 6);
          const where = (f) => {
            const fo = folders.find((x) => x.id === f.folder_id);
            const sec = fo ? (SECTIONS.find((s2) => s2.key === fo.scope)?.title || "") : "";
            return [sec, fo?.name].filter(Boolean).join(" › ");
          };
          if (!term && list.length === 0) return null;
          return (
            <Card title={term ? `Results for "${q.trim()}"` : "Recently added"} subtitle={term ? `${list.length} document(s) found` : "The latest documents you can see"}>
              {list.length === 0 ? <Empty title="No document matches" text="Try a different word." /> : (
                <ul className="divide-y divide-slate-700/50">
                  {list.map((f) => (
                    <li key={f.id} className="flex items-center gap-3 py-2.5">
                      <FileText size={16} className="shrink-0 text-blue-400" />
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-white">{f.file_name}</span><span className="block truncate text-xs text-slate-500">{where(f)} · {fmtDate(f.created_at)}</span></span>
                      <button title="Preview" onClick={() => open(f, false)} className="text-slate-400 hover:text-blue-300"><Eye size={16} /></button>
                      <button title="Download" onClick={() => open(f, true)} className="text-slate-400 hover:text-blue-300"><Download size={16} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })()}
        <div className="grid gap-5 md:grid-cols-3">
          {SECTIONS.map(({ key, title, text, icon: Icon }) => (
            <button key={key} onClick={() => setScope(key)} className="rounded-2xl border border-slate-700/70 bg-[#111C32] p-6 text-left transition hover:-translate-y-0.5 hover:border-blue-500/60">
              <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-blue-500/10 text-blue-400"><Icon size={26} /></span>
              <h3 className="text-lg font-bold text-white">{title}</h3>
              <p className="mt-1 text-sm text-slate-400">{text}</p>
              <p className="mt-3 text-xs text-slate-500">
                {`${folders.filter((f) => f.scope === key && !f.parent_id).length} folder(s)`}
              </p>
            </button>
          ))}
        </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-white">{current?.name || sectionTitle}</h2>
            <div className="flex gap-2">
              {canMakeFolder && <button className={btnGhost} onClick={() => setNewFolder(true)}><FolderPlus size={16} className="mr-1.5 inline" />New folder</button>}
              {canUploadHere && <>
                <input ref={fileInput} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
                <button className={btnPrimary} disabled={busy} onClick={() => fileInput.current?.click()}><Upload size={16} className="mr-1.5 inline" />{busy ? "Uploading..." : "Upload documents"}</button>
              </>}
            </div>
          </div>

          {childFolders.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {childFolders.map((f) => folderCard(f, () => setPath([...path, f.id]), `${countIn(f.id)} document(s)${f.is_default ? " · default" : ""}`))}
            </div>
          )}
          {!current && childFolders.length === 0 && <Empty title="No folders yet" text="Use New folder to create the first one." />}

          {current && (
            <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
              className={drag ? "rounded-2xl ring-2 ring-blue-500" : ""}>
            <Card title="Documents" subtitle="PDF, images, Excel, Word and other files. Click Upload or drop files here.">
              {files.filter((f) => f.folder_id === current.id).length === 0 ? <Empty title="No documents here yet" text="Click Upload documents to attach files." /> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead><tr className={head}><th className={th}>Name</th><th className={th}>Type</th><th className={th}>Size</th><th className={th}>Uploaded by</th><th className={th}>Uploaded</th><th className={th}></th></tr></thead>
                    <tbody className="divide-y divide-slate-700/50">
                      {files.filter((f) => f.folder_id === current.id).map((f) => (
                        <tr key={f.id} className="hover:bg-blue-500/[0.05]">
                          <td className="px-5 py-3"><span className="flex items-center gap-2 font-semibold text-white"><FileText size={16} className="text-blue-400" />{f.file_name}</span></td>
                          <td className="px-5 py-3 text-slate-300">{kind(f)}</td>
                          <td className="px-5 py-3 text-slate-400">{fmtSize(f.size_bytes)}</td>
                          <td className="px-5 py-3 text-slate-300">{personName(d.people, f.uploaded_by)}<span className="block text-xs capitalize text-slate-500">{(d.people[f.uploaded_by]?.role || "").replace(/_/g, " ")}</span></td>
                          <td className="px-5 py-3 text-slate-400">{fmtDate(f.created_at)}</td>
                          <td className="px-5 py-3"><div className="flex justify-end gap-3 text-slate-400">
                            <button title="Preview" onClick={() => open(f, false)} className="hover:text-blue-300"><Eye size={16} /></button>
                            <button title="Download" onClick={() => open(f, true)} className="hover:text-blue-300"><Download size={16} /></button>
                            {(f.uploaded_by === me?.id || me?.role === "admin") && <button title="Delete" onClick={() => remove(f)} className="hover:text-red-400"><Trash2 size={16} /></button>}
                          </div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            </div>
          )}
        </div>
      )}

      {newFolder && (
        <Modal title="New folder" subtitle={current ? `Inside ${current.name}` : sectionTitle} onClose={() => setNewFolder(false)}
          footer={<><button className={btnGhost} onClick={() => setNewFolder(false)}>Cancel</button><button className={btnPrimary} disabled={busy || !folderName.trim()} onClick={createFolder}>Create</button></>}>
          <Field label="Name"><input autoFocus className={inputCls} value={folderName} onChange={(e) => setFolderName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && createFolder()} placeholder="Folder name" /></Field>
        </Modal>
      )}
    </Page>
  );
}
