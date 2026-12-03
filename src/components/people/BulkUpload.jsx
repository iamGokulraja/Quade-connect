import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, Download, FileSpreadsheet, KeyRound, Loader2, UploadCloud, UserPlus, X } from "lucide-react";

import { callEdge, useRecentImports, useRefreshPeople } from "../../hooks/people";
import { parseSpreadsheet } from "../../lib/sheetImport";
import { EXTRA, FIELDS, IGNORE, ROLE_OPTIONS, TEMPLATE_HEADERS, TEMPLATE_SAMPLE, autoMap, buildRows } from "../../lib/importFields";
import { Card, Empty, ErrorBox, Loading, btnPrimary, inputCls } from "../ui";
import toast from "../../lib/toast";

const CHUNK = 25;
const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const toCsv = (rows) => "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const STATUS = {
  created: ["Created", "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"],
  skipped: ["Already exists", "border-amber-500/30 bg-amber-500/10 text-amber-300"],
  failed: ["Failed", "border-red-500/30 bg-red-500/10 text-red-300"],
};
const Step = ({ n, title, children }) => (
  <section className="rounded-2xl border border-slate-700/70 bg-[#111C32] p-5">
    <h3 className="mb-3 flex items-center gap-2.5 text-sm font-bold text-white"><span className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-violet-600 text-xs">{n}</span>{title}</h3>
    {children}
  </section>
);

// HR: upload the exported Google Form sheet (.xlsx / .csv). Every row becomes a login account with a temporary password.
export default function BulkUpload() {
  const refresh = useRefreshPeople();
  const recent = useRecentImports();
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [sheet, setSheet] = useState(null);      // { headers, rows }
  const [map, setMap] = useState([]);
  const [defaultRole, setDefaultRole] = useState("employee");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);  // { done, total }
  const [results, setResults] = useState(null);
  const [over, setOver] = useState(false);

  const built = useMemo(() => (sheet ? buildRows(sheet.headers, sheet.rows, map, defaultRole) : []), [sheet, map, defaultRole]);
  const ready = built.filter((b) => b.issues.length === 0);
  const problems = built.length - ready.length;

  const reset = () => { setFile(null); setSheet(null); setMap([]); setResults(null); setProgress(null); setError(""); if (input.current) input.current.value = ""; };
  const pick = async (f) => {
    if (!f) return;
    reset(); setReading(true);
    try {
      const s = await parseSpreadsheet(f);
      setFile(f); setSheet(s); setMap(autoMap(s.headers));
    } catch (e) { setError(e.message || "This file could not be read."); }
    finally { setReading(false); }
  };

  const create = async () => {
    setError(""); setResults(null);
    const payload = ready.map((b) => b.row);
    const out = [];
    try {
      for (let i = 0; i < payload.length; i += CHUNK) {
        setProgress({ done: i, total: payload.length });
        const r = await callEdge("bulk-create-users", { action: "create", rows: payload.slice(i, i + CHUNK) });
        out.push(...(r.results || []));
      }
      setProgress({ done: payload.length, total: payload.length });
    } catch (e) { setError(`${e.message}${out.length ? ` (${out.length} people were already processed; see the list below.)` : ""}`); }
    setResults(out); refresh();
    const made = out.filter((x) => x.status === "created").length;
    if (made) toast.success(`${made} account${made === 1 ? "" : "s"} created.`);
    setProgress(null);
  };

  const created = (results || []).filter((r) => r.status === "created");
  const credentials = () => download(`quade-new-accounts-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([["Name", "Email", "Role", "Temporary password"], ...created.map((r) => [r.name, r.email, r.role, r.password])]));
  const copyAll = () => { navigator.clipboard?.writeText(created.map((r) => `${r.name}\t${r.email}\t${r.password}`).join("\n")); toast.success("Copied."); };

  const busy = !!progress;
  return (
    <div className="space-y-5">
      <ErrorBox error={error ? new Error(error) : null} />

      <Step n={1} title="Get the sheet">
        <p className="text-sm text-slate-400">Use your Google Form responses: in Google Sheets choose <b className="text-slate-200">File &gt; Download &gt; Microsoft Excel (.xlsx)</b> or <b className="text-slate-200">CSV</b>. Column names are matched automatically; you can fix any match below.</p>
        <button type="button" onClick={() => download("quade-employee-template.csv", toCsv([TEMPLATE_HEADERS, TEMPLATE_SAMPLE]))}
          className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-500 hover:text-white"><Download size={14} /> Download a blank template</button>
      </Step>

      <Step n={2} title="Upload it">
        <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); }}
          onClick={() => !busy && input.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && input.current?.click()}
          className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-9 text-center transition ${over ? "border-pink-400 bg-pink-500/10" : "border-slate-600 hover:border-sky-500 hover:bg-white/[0.03]"}`}>
          {reading ? <Loader2 className="animate-spin text-sky-400" /> : file ? <FileSpreadsheet size={30} className="text-emerald-400" /> : <UploadCloud size={30} className="text-sky-400" />}
          <p className="text-sm font-semibold text-white">{file ? file.name : "Drop your .xlsx or .csv here, or click to choose"}</p>
          <p className="text-xs text-slate-400">{sheet ? `${sheet.rows.length} people found` : "Up to 500 people, 5 MB"}</p>
        </div>
        <input ref={input} type="file" hidden accept=".xlsx,.csv" onChange={(e) => pick(e.target.files?.[0])} />
        {file && !busy && <button type="button" onClick={reset} className="mt-2 text-xs font-medium text-slate-400 hover:text-white">Choose a different file</button>}
      </Step>

      {sheet && !results && (
        <>
          <Step n={3} title="Check the columns">
            <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
              <label className="text-slate-300" htmlFor="def-role">Role for people with no role in the sheet:</label>
              <select id="def-role" value={defaultRole} onChange={(e) => setDefaultRole(e.target.value)} className={`${inputCls} !w-auto`}>{ROLE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-700/70">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="bg-[#0D172A] text-xs uppercase tracking-wider text-slate-400"><tr><th className="px-4 py-2.5">Column in your sheet</th><th className="px-4 py-2.5">Example</th><th className="px-4 py-2.5">Store it as</th></tr></thead>
                <tbody className="divide-y divide-slate-700/50">
                  {sheet.headers.map((h, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2 font-medium text-white">{h}</td>
                      <td className="max-w-[14rem] truncate px-4 py-2 text-slate-400">{sheet.rows.find((r) => r[i])?.[i] || "-"}</td>
                      <td className="px-4 py-2">
                        <select value={map[i]} onChange={(e) => setMap((m) => m.map((x, k) => (k === i ? e.target.value : x)))} className={`${inputCls} !py-1.5 !text-xs`} aria-label={`Field for ${h}`}>
                          {FIELDS.map((f) => <option key={f.key} value={f.key} disabled={map.includes(f.key) && map[i] !== f.key}>{f.label}{f.required ? " *" : ""}</option>)}
                          <option value={EXTRA}>Keep as extra information</option>
                          <option value={IGNORE}>Do not import</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!map.includes("email") && <p className="mt-3 flex items-center gap-2 text-sm text-amber-300"><AlertTriangle size={15} /> Choose which column holds the e-mail address.</p>}
            {!map.includes("full_name") && <p className="mt-2 flex items-center gap-2 text-sm text-amber-300"><AlertTriangle size={15} /> Choose which column holds the full name.</p>}
          </Step>

          <Step n={4} title="Review and create accounts">
            <div className="mb-3 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">{ready.length} ready</span>
              {problems > 0 && <span className="rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-red-300">{problems} need fixing (skipped)</span>}
            </div>
            <ul className="max-h-72 divide-y divide-slate-700/50 overflow-y-auto rounded-xl border border-slate-700/70">
              {built.map((b) => (
                <li key={b.line} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                  <span className="w-12 shrink-0 text-xs text-slate-500">Row {b.line}</span>
                  <span className="min-w-0 flex-1"><span className="font-medium text-white">{b.row.full_name || "(no name)"}</span> <span className="text-slate-400">{b.row.email || ""}</span> <span className="text-xs capitalize text-sky-300">{(b.row.role || "").replace("_", " ")}</span>
                    {b.issues.map((m) => <span key={m} className="block text-xs text-red-300">{m}</span>)}
                    {b.notes.map((m) => <span key={m} className="block text-xs text-amber-300">{m}</span>)}</span>
                  {b.issues.length === 0 && <CheckCircle2 size={16} className="text-emerald-400" />}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" disabled={busy || ready.length === 0 || !map.includes("email") || !map.includes("full_name")} onClick={create} className={`${btnPrimary} px-6`}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />} {busy ? `Creating ${progress.done}/${progress.total}…` : `Create ${ready.length} account${ready.length === 1 ? "" : "s"}`}
              </button>
              <p className="text-xs text-slate-400">Each person gets a temporary password and must choose their own at first sign-in. No e-mail is sent.</p>
            </div>
          </Step>
        </>
      )}

      {results && (
        <Step n={5} title="Done">
          <div className="mb-3 flex flex-wrap gap-2 text-xs font-semibold">
            {["created", "skipped", "failed"].map((k) => { const n = results.filter((r) => r.status === k).length; return n ? <span key={k} className={`rounded-full border px-3 py-1 ${STATUS[k][1]}`}>{n} {STATUS[k][0].toLowerCase()}</span> : null; })}
          </div>
          {created.length > 0 && (
            <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
              <p className="flex items-center gap-2 font-semibold"><KeyRound size={15} /> Save the passwords now. They are shown only once.</p>
              <p className="mt-1 text-xs text-amber-200/80">Share each person’s e-mail and temporary password privately. If someone forgets theirs later, open their profile in People and reset it.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={credentials} className={btnPrimary}><Download size={15} /> Download list (CSV)</button>
                <button type="button" onClick={copyAll} className="inline-flex items-center gap-2 rounded-lg border border-amber-400/40 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/10"><Copy size={14} /> Copy all</button>
              </div>
            </div>
          )}
          <ul className="max-h-80 divide-y divide-slate-700/50 overflow-y-auto rounded-xl border border-slate-700/70">
            {results.map((r, i) => (
              <li key={r.email + i} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1"><span className="font-medium text-white">{r.name || r.email}</span> <span className="text-slate-400">{r.email}</span><span className="block text-xs text-slate-400">{r.message}</span></span>
                {r.password && <code className="rounded bg-slate-900 px-2 py-1 text-xs text-emerald-300">{r.password}</code>}
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${(STATUS[r.status] || STATUS.failed)[1]}`}>{(STATUS[r.status] || STATUS.failed)[0]}</span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={reset} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"><X size={14} /> Upload another sheet</button>
        </Step>
      )}

      <Card title="Recently added from sheets" subtitle="The latest accounts created by upload.">
        <ErrorBox error={recent.error} />
        {recent.isLoading ? <Loading /> : (recent.data || []).length === 0 ? <Empty icon={FileSpreadsheet} title="Nothing uploaded yet" text="Accounts you create from a sheet are listed here." /> : (
          <ul className="divide-y divide-slate-700/50">
            {recent.data.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span className="truncate text-white">{r.target_email}</span><span className="shrink-0 text-xs text-slate-400">{new Date(r.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span></li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
