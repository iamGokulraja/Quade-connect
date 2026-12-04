import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Heart, Quote, Sparkles, X } from "lucide-react";
import { getDailyQuote, setDailyQuoteLiked } from "../../lib/dailyQuoteApi";
import { dailyQuotePopupKey } from "../../lib/dailyQuoteSession";
import toast from "../../lib/toast";

export default function DailyQuotePopup({ employeeId }) {
  const client = useQueryClient();
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const quoteQuery = useQuery({
    queryKey: ["daily-quote", employeeId],
    queryFn: getDailyQuote,
    enabled: !!employeeId,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
  const quote = quoteQuery.data;

  useEffect(() => {
    if (!quote?.quote_date || !employeeId) return;
    const key = dailyQuotePopupKey(employeeId, quote.quote_date);
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "shown");
    } catch { /* Show once for this mount if session storage is unavailable. */ }
    // Open after the signed-in employee's persisted quote has loaded.
    // oxlint-disable-next-line react/set-state-in-effect
    setOpen(true);
  }, [employeeId, quote?.quote_date]);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...(dialogRef.current?.querySelectorAll('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])') || [])];
      if (!focusable.length) { event.preventDefault(); dialogRef.current?.focus(); }
      else if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0]?.focus(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [open]);

  const likeMutation = useMutation({
    mutationFn: ({ quoteDate, liked }) => setDailyQuoteLiked(quoteDate, liked),
    onMutate: async ({ liked }) => {
      await client.cancelQueries({ queryKey: ["daily-quote", employeeId] });
      const previous = client.getQueryData(["daily-quote", employeeId]);
      client.setQueryData(["daily-quote", employeeId], (current) => current ? { ...current, liked } : current);
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) client.setQueryData(["daily-quote", employeeId], context.previous);
      toast.error(error.message);
    },
    onSuccess: (savedQuote) => client.setQueryData(["daily-quote", employeeId], savedQuote),
    onSettled: () => client.invalidateQueries({ queryKey: ["daily-quote", employeeId] }),
  });

  const copyQuote = async () => {
    if (!quote) return;
    try {
      await navigator.clipboard.writeText(`“${quote.quote_text}” — ${quote.author}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      toast.success("Quote copied.");
    } catch {
      toast.error("Clipboard access is unavailable in this browser.");
    }
  };

  if (!open || !quote || typeof document === "undefined") return null;
  const dateLabel = new Date(`${quote.quote_date}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="daily-quote-dialog-title" aria-describedby="daily-quote-dialog-text" tabIndex={-1} className="relative my-auto w-full max-w-xl overflow-hidden rounded-3xl border border-sky-300/25 bg-gradient-to-br from-[#172B4A] via-[#121E34] to-[#0E1729] shadow-[0_30px_100px_rgba(0,0,0,0.65)]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-blue-400/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 left-8 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl" />
        <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label="Close daily quote" className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"><X size={18} /></button>

        <div className="relative px-6 pb-6 pt-8 text-center sm:px-10 sm:pb-9 sm:pt-10">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-sky-300/25 bg-sky-300/10 text-sky-200"><Sparkles size={22} aria-hidden="true" /></span>
          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.2em] text-sky-300">A thought for your day · {dateLabel}</p>
          <h2 id="daily-quote-dialog-title" className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">Welcome to QUADE Connect</h2>

          <div className="mt-7 flex justify-center gap-3 text-left sm:gap-4">
            <Quote size={24} aria-hidden="true" className="mt-1 shrink-0 rotate-180 text-sky-300/80" />
            <blockquote id="daily-quote-dialog-text" className="text-lg font-medium leading-relaxed text-slate-100 sm:text-xl">{quote.quote_text}</blockquote>
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-300">{quote.author}</p>
          <p className="mt-1 text-xs text-slate-500">Source: {quote.source}</p>

          <div className="mt-8 flex flex-wrap justify-center gap-2.5 border-t border-white/10 pt-5">
            <button type="button" onClick={() => likeMutation.mutate({ quoteDate: quote.quote_date, liked: !quote.liked })} disabled={likeMutation.isPending} aria-pressed={quote.liked} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-300 disabled:opacity-60 ${quote.liked ? "border-pink-300/40 bg-pink-400/15 text-pink-100" : "border-white/15 bg-white/5 text-slate-200 hover:border-pink-300/40 hover:text-pink-100"}`}>
              <Heart size={16} aria-hidden="true" className={quote.liked ? "fill-current" : ""} /> {quote.liked ? "Liked" : "Like quote"}
            </button>
            <button type="button" onClick={copyQuote} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-slate-200 transition hover:border-sky-300/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300">
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {copied ? "Copied" : "Copy quote"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="inline-flex min-h-11 basis-full items-center justify-center rounded-xl bg-blue-600 px-5 text-sm font-bold text-white transition hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 sm:basis-auto">Continue to QUADE Connect</button>
          </div>
          <p className="mt-4 text-[11px] text-slate-500">Your quote stays with you for today.</p>
        </div>
      </section>
    </div>,
    document.body,
  );
}
