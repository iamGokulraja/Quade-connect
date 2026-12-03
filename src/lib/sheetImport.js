// Reads an Excel (.xlsx) or CSV (.csv) file in the browser, with no extra packages.
// Returns { headers: string[], rows: string[][] } (first row = headers; empty rows dropped; dates become YYYY-MM-DD).

export const MAX_FILE_MB = 5;
export const MAX_ROWS = 500;

const dec = new TextDecoder("utf-8");
const unxml = (t) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");
const colIndex = (ref) => [...ref.replace(/[0-9]/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

// ---------- CSV ----------
export function parseCsv(text) {
  const t = text.replace(/^﻿/, "");
  const first = t.split(/\r?\n/, 1)[0] || "";
  const delim = [",", ";", "\t"].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = []; let cell = ""; let q = false;
  for (let i = 0; i < t.length; i += 1) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i += 1; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i += 1; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// ---------- XLSX (a zip of XML files) ----------
async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function unzip(buf) {
  const v = new DataView(buf); const u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i -= 1) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("This file is not a valid .xlsx workbook.");
  const count = v.getUint16(eocd + 10, true); let p = v.getUint32(eocd + 16, true);
  const files = {};
  for (let n = 0; n < count; n += 1) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true); const csize = v.getUint32(p + 20, true);
    const nlen = v.getUint16(p + 28, true); const elen = v.getUint16(p + 30, true); const clen = v.getUint16(p + 32, true);
    const off = v.getUint32(p + 42, true); const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    files[name] = { method, csize, off };
    p += 46 + nlen + elen + clen;
  }
  const read = async (name) => {
    const f = files[name]; if (!f) return null;
    const lh = f.off; const start = lh + 30 + v.getUint16(lh + 26, true) + v.getUint16(lh + 28, true);
    const raw = u8.subarray(start, start + f.csize);
    return dec.decode(f.method === 0 ? raw : await inflate(raw));
  };
  return { read, has: (n) => !!files[n] };
}

const BUILTIN_DATE = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
const isDateFmt = (code) => /[dmyhs]/i.test(code.replace(/\[[^\]]*\]|"[^"]*"|\\./g, "")) && !/^general$/i.test(code);
const pad = (n) => String(n).padStart(2, "0");
// Excel serial day number -> YYYY-MM-DD (or "YYYY-MM-DD HH:MM" when it has a time part)
export function excelDate(serial) {
  const ms = Math.round((serial - 25569) * 86400000); const d = new Date(ms);
  const day = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return serial % 1 ? `${day} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` : day;
}

// 9.8765E+9 -> "9876500000" (phone numbers typed as numbers must not turn into exponents)
const plainNumber = (v) => { const n = Number(v); return /e/i.test(v) && Number.isFinite(n) && Number.isInteger(n) && Math.abs(n) < 1e21 ? BigInt(n).toString() : v; };

export async function parseXlsx(buf) {
  const zip = await unzip(buf);
  const wb = (await zip.read("xl/workbook.xml")) || "";
  const rels = (await zip.read("xl/_rels/workbook.xml.rels")) || "";
  const firstSheet = wb.match(/<sheet\b[^>]*>/)?.[0] || "";
  const rid = firstSheet.match(/r:id="([^"]+)"/)?.[1];
  let target = rid && rels.match(new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*>`))?.[0]?.match(/Target="([^"]+)"/)?.[1];
  target = target ? (target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`) : "xl/worksheets/sheet1.xml";
  const sheet = await zip.read(target);
  if (!sheet) throw new Error("The first sheet of this workbook could not be read.");

  const shared = [];
  const sst = await zip.read("xl/sharedStrings.xml");
  if (sst) for (const m of sst.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(unxml([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join("")));

  const styles = (await zip.read("xl/styles.xml")) || "";
  const custom = {}; for (const m of styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)) custom[m[1]] = unxml(m[2]);
  const xfs = (styles.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0] || "").match(/<xf\b[^>]*>/g) || [];
  const dateStyle = xfs.map((x) => { const id = +(x.match(/numFmtId="(\d+)"/)?.[1] || 0); return BUILTIN_DATE.has(id) || (custom[id] ? isDateFmt(custom[id]) : false); });

  const rows = [];
  for (const rm of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1]; const inner = cm[2] || "";
      const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1]; if (!ref) continue;
      const type = attrs.match(/\bt="(\w+)"/)?.[1]; const style = +(attrs.match(/\bs="(\d+)"/)?.[1] || 0);
      const val = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
      let out = "";
      if (type === "s") out = shared[+val] ?? "";
      else if (type === "inlineStr") out = unxml([...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(""));
      else if (type === "b") out = val === "1" ? "TRUE" : "FALSE";
      else if (val !== undefined) out = type === "str" || type === "e" ? unxml(val) : dateStyle[style] ? excelDate(+val) : plainNumber(val);
      row[colIndex(ref)] = out;
    }
    rows.push(Array.from(row, (c) => c ?? ""));
  }
  return rows;
}

// ---------- entry point ----------
export async function parseSpreadsheet(file) {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`This file is larger than ${MAX_FILE_MB} MB.`);
  const name = file.name.toLowerCase();
  let rows;
  if (name.endsWith(".csv")) rows = parseCsv(dec.decode(await file.arrayBuffer()));
  else if (name.endsWith(".xlsx")) rows = await parseXlsx(await file.arrayBuffer());
  else throw new Error("Please choose an Excel (.xlsx) or CSV (.csv) file. In Google Sheets use File > Download.");
  rows = rows.map((r) => r.map((c) => String(c ?? "").trim())).filter((r) => r.some((c) => c !== ""));
  if (rows.length < 2) throw new Error("The sheet needs a header row and at least one person.");
  const headers = rows[0].map((h, i) => h || `Column ${i + 1}`);
  const body = rows.slice(1).map((r) => headers.map((_, i) => r[i] ?? ""));
  if (body.length > MAX_ROWS) throw new Error(`The sheet has ${body.length} people. Upload at most ${MAX_ROWS} at a time.`);
  return { headers, rows: body };
}
