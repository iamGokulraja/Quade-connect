import { Children, cloneElement, isValidElement, useEffect, useId, useRef } from "react";
import { LoaderCircle, AlertCircle, X } from "lucide-react";
import { STATUS_STYLE, PRIORITY_STYLE, statusLabel, priorityLabel } from "../lib/constants";
import { label } from "../lib/utils";

export const inputCls =
  "w-full rounded-xl border border-slate-700 bg-[#0D172A] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/50 disabled:opacity-60";

export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50";

export function Page({ eyebrow, title, subtitle, actions, children }) {
  return (
    <div className="min-h-screen bg-[#0B1120] p-4 text-slate-100 sm:p-5 md:p-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
        <div>
          {eyebrow && (
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.25em] text-blue-400">
              {eyebrow}
            </p>
          )}
          <h1 className="text-2xl font-bold text-white sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-slate-400">{subtitle}</p>}
        </div>
        {actions}
      </header>
      {children}
    </div>
  );
}

export function Card({ title, subtitle, actions, children, className = "" }) {
  return (
    <section
      className={`overflow-hidden rounded-2xl border border-slate-700/70 bg-[#111C32] ${className}`}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/70 p-5">
          <div>
            <h2 className="text-lg font-semibold text-white">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

const TONES = {
  blue: "border-blue-500/20",
  green: "border-emerald-500/20",
  amber: "border-amber-500/20",
  red: "border-red-500/20",
  slate: "border-slate-700/70",
  violet: "border-violet-500/20",
  pink: "border-pink-500/20",
  cyan: "border-cyan-500/20",
  orange: "border-orange-500/20",
};
const TONE_BAR = { blue: "bg-sky-500", green: "bg-emerald-500", amber: "bg-amber-500", red: "bg-red-500", slate: "bg-slate-500", violet: "bg-violet-500", pink: "bg-pink-500", cyan: "bg-cyan-500", orange: "bg-orange-500" };

export function StatCard({ label: text, value, hint, tone = "blue", loading }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl border bg-[#111C32] p-5 ${TONES[tone] || TONES.blue}`}>
      <span className={`absolute inset-x-0 top-0 h-1 ${TONE_BAR[tone] || TONE_BAR.blue}`} />
      <p className="text-sm text-slate-400">{text}</p>
      <h2 className="mt-3 text-3xl font-bold text-white">{loading ? "..." : value}</h2>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

const TONE_CYCLE = ["blue", "violet", "pink", "emerald", "amber", "cyan"];
TONES.emerald = TONES.green; TONE_BAR.emerald = TONE_BAR.green;
// Cards without a tone of their own take the next colour in the cycle, so a row of numbers is not all one blue.
export function StatGrid({ children }) {
  const { list } = Children.toArray(children).reduce(({ list: items, index }, child) => {
    if (!isValidElement(child)) return { list: [...items, child], index };
    const item = child.props.tone ? child : cloneElement(child, { tone: TONE_CYCLE[index % TONE_CYCLE.length] });
    return { list: [...items, item], index: index + 1 };
  }, { list: [], index: 0 });
  return (
    <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {list}
    </section>
  );
}

export function Badge({ status, label: text }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium capitalize ${
        STATUS_STYLE[status] || STATUS_STYLE.planned
      }`}
    >
      {text || statusLabel(status) || label(status) || "not set"}
    </span>
  );
}

export const Priority = ({ value }) => (
  <span className={`font-medium ${PRIORITY_STYLE[value] || PRIORITY_STYLE.medium}`}>
    {priorityLabel(value)}
  </span>
);

export function Loading({ text = "Loading..." }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center gap-3 py-16 text-slate-400">
      <LoaderCircle size={20} aria-hidden="true" className="animate-spin" />
      {text}
    </div>
  );
}

export function Empty({ icon: Icon, title, text }) {
  return (
    <div className="px-5 py-14 text-center">
      {Icon && <Icon size={32} className="mx-auto text-slate-500" />}
      <p className="mt-4 font-medium text-slate-300">{title}</p>
      {text && <p className="mt-2 text-xs text-slate-500">{text}</p>}
    </div>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
      <AlertCircle size={18} className="mt-0.5 shrink-0" />
      {typeof error === "string" ? error : error.message}
    </div>
  );
}

export function Modal({ title, subtitle, onClose, children, footer, wide }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const focusable = () => dialogRef.current?.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])') || [];
    focusable()[0]?.focus();
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, []);
  const keepFocusInDialog = (event) => {
    if (event.key === "Escape") { event.stopPropagation(); onClose?.(); return; }
    if (event.key !== "Tab") return;
    const items = [...(dialogRef.current?.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])') || [])];
    if (!items.length) { event.preventDefault(); dialogRef.current?.focus(); return; }
    if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus(); }
    else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus(); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={dialogRef}
        tabIndex={-1}
        onKeyDown={keepFocusInDialog}
        className={`my-6 w-full overflow-hidden rounded-2xl border border-slate-700 bg-[#111C32] shadow-2xl ${
          wide ? "max-w-3xl" : "max-w-xl"
        }`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-700 p-5">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-xl font-bold text-white">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-700 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>
        <div className="space-y-4 p-5">{children}</div>
        {footer && (
          <div className="flex justify-end gap-3 border-t border-slate-700 bg-[#0D172A] p-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export const Field = ({ label: text, children }) => (
  <label className="block text-sm">
    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
      {text}
    </span>
    {children}
  </label>
);
