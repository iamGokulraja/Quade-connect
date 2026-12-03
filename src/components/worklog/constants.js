export const PRIORITIES = [
  { key: "urgent", label: "Urgent", cls: "text-red-300" },
  { key: "high", label: "High", cls: "text-orange-300" },
  { key: "normal", label: "Normal", cls: "text-slate-200" },
  { key: "low", label: "Low", cls: "text-slate-400" },
];
export const REASON_CHIPS = ["Client RFI pending", "QC rework", "Scope expanded", "Waiting on teammate", "Waiting on PM / lead", "Ran out of time"];
export const ENERGY = [
  { key: "great", label: "Great", emoji: "😄" },
  { key: "steady", label: "Steady", emoji: "🙂" },
  { key: "stretched", label: "Stretched", emoji: "😓" },
];
// the standard 8:30 - 17:30 day
export const TEMPLATE = [
  { start: "08:30", end: "10:30" }, { start: "10:30", end: "12:30" },
  { start: "12:30", end: "13:30", is_break: true, task_name: "Lunch Break" },
  { start: "13:30", end: "15:30" }, { start: "15:30", end: "17:30" },
];
const uid = () => Math.random().toString(36).slice(2, 10);
export const blank = (o = {}) => ({ key: uid(), start: "", end: "", is_break: false, project_id: "", task_id: "", task_name: "", deliverable: "", priority: "normal", notes: "", carried: false, ...o });
export const t5 = (t) => (t || "").slice(0, 5);
export const fmt12 = (t) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
// start from the standard day; unfinished tasks of the last pulse go into the first work slots
export function buildDay(carried = []) {
  const rows = TEMPLATE.map((t) => blank(t));
  const work = rows.filter((r) => !r.is_break);
  carried.forEach((c, i) => {
    const data = { project_id: c.project_id || "", task_id: c.task_id || "", task_name: c.task_name || "", deliverable: c.deliverable || "", priority: c.priority || "normal", notes: c.reason ? `Carried over: ${c.reason}` : "Carried over", carried: true };
    if (work[i]) Object.assign(work[i], data);
    else { const last = rows[rows.length - 1]; const [h, m] = last.end.split(":").map(Number); rows.push(blank({ start: last.end, end: `${String(Math.min(h + 1, 23)).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ...data })); }
  });
  return rows;
}
export const fromServer = (rows) => rows.map((r) => blank({ start: t5(r.start_time), end: t5(r.end_time), is_break: r.is_break, project_id: r.project_id || "", task_id: r.task_id || "", task_name: r.task_name, deliverable: r.deliverable || "", priority: r.priority, notes: r.notes || "", carried: r.carried_over }));
export const toServer = (rows) => rows.map((r) => ({ start: r.start, end: r.end, is_break: r.is_break, project_id: r.project_id || null, task_id: r.task_id || null, task_name: r.task_name, deliverable: r.deliverable, priority: r.priority, notes: r.notes, carried: r.carried }));
