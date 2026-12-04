import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Heart, Quote, Sparkles, X } from "lucide-react";
import { getDailyQuote, setDailyQuoteDismissed, setDailyQuoteLiked } from "../../lib/dailyQuoteApi";
import toast from "../../lib/toast";

export default function DailyQuotePopup({ userId }) {
  const client = useQueryClient();
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const closeTimerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [copied, setCopied] = useState(false);
  const quoteQuery = useQuery({
    queryKey: ["daily-quote", userId],
    queryFn: getDailyQuote,
    enabled: !!userId,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
  const quote = quoteQuery.data;

  useEffect(() => {
    if (!quote?.quote_date || quote.dismissed_at) return;
    setRendered(true);
    const frame = window.requestAnimationFrame(() => setOpen(true));
    return () => window.cancelAnimationFrame(frame);
  }, [quote?.quote_date, quote?.dismissed_at]);

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  const closePopup = () => {
    if (!quote || !open) return;
    setOpen(false);
    closeTimerRef.current = window.setTimeout(() => setRendered(false), 220);
    dismissMutation.mutate({ quoteDate: quote.quote_date, dismissed: true });
  };

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closePopup();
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
      await client.cancelQueries({ queryKey: ["daily-quote", userId] });
      const previous = client.getQueryData(["daily-quote", userId]);
      client.setQueryData(["daily-quote", userId], (current) => current ? { ...current, liked } : current);
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) client.setQueryData(["daily-quote", userId], context.previous);
      toast.error(error.message);
    },
    onSuccess: (savedQuote) => client.setQueryData(["daily-quote", userId], savedQuote),
    onSettled: () => client.invalidateQueries({ queryKey: ["daily-quote", userId] }),
  });

  const dismissMutation = useMutation({
    mutationFn: ({ quoteDate, dismissed }) => setDailyQuoteDismissed(quoteDate, dismissed),
    onMutate: async ({ dismissed }) => {
      await client.cancelQueries({ queryKey: ["daily-quote", userId] });
      const previous = client.getQueryData(["daily-quote", userId]);
      client.setQueryData(["daily-quote", userId], (current) => current ? { ...current, dismissed_at: dismissed ? new Date().toISOString() : null } : current);
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) client.setQueryData(["daily-quote", userId], context.previous);
      toast.error(`Could not save this dismissal: ${error.message}`);
    },
    onSuccess: (savedQuote) => client.setQueryData(["daily-quote", userId], savedQuote),
    onSettled: () => client.invalidateQueries({ queryKey: ["daily-quote", userId] }),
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

  if (!rendered || !quote || typeof document === "undefined") return null;
  const dateLabel = new Date(`${quote.quote_date}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return createPortal(
    <div className={`pointer-events-none fixed inset-x-0 top-0 z-[100] flex justify-center px-3 pt-4 sm:px-5 sm:pt-6 transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="daily-quote-dialog-title" aria-describedby="daily-quote-dialog-text" tabIndex={-1} className={`pointer-events-auto relative w-full max-w-md overflow-hidden rounded-2xl border border-sky-300/25 bg-gradient-to-br from-[#172B4A] via-[#121E34] to-[#0E1729] shadow-[0_18px_60px_rgba(0,0,0,0.5)] transition-[opacity,transform] duration-200 ease-out ${open ? "translate-y-0 scale-100 opacity-100" : "-translate-y-3 scale-[0.98] opacity-0"}`}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-blue-400/15 blur-3xl" />
        <button ref={closeRef} type="button" onClick={closePopup} aria-label="Close daily quote" className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"><X size={17} /></button>

        <div className="relative px-5 pb-4 pt-5 text-center sm:px-6 sm:pb-5">
          <div className="flex items-center justify-center gap-2 pr-8 text-sky-300"><Sparkles size={16} aria-hidden="true" /><p className="text-[10px] font-bold uppercase tracking-[0.16em]">A thought for your day · {dateLabel}</p></div>
          <h2 id="daily-quote-dialog-title" className="mt-2 text-lg font-bold tracking-tight text-white">Welcome to QUADE Connect</h2>

          <div className="mt-3 flex justify-center gap-2.5 text-left">
            <Quote size={19} aria-hidden="true" className="mt-0.5 shrink-0 rotate-180 text-sky-300/80" />
            <blockquote id="daily-quote-dialog-text" className="max-h-24 overflow-y-auto text-sm font-medium leading-relaxed text-slate-100 sm:text-base">{quote.quote_text}</blockquote>
          </div>
          <p className="mt-2 text-xs font-semibold text-slate-300">{quote.author}</p>
          <p className="mt-0.5 text-[10px] text-slate-500">Source: {quote.source}</p>

          <div className="mt-4 flex flex-wrap justify-center gap-2 border-t border-white/10 pt-3">
            <button type="button" onClick={() => likeMutation.mutate({ quoteDate: quote.quote_date, liked: !quote.liked })} disabled={likeMutation.isPending} aria-pressed={quote.liked} className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-300 disabled:opacity-60 ${quote.liked ? "border-pink-300/40 bg-pink-400/15 text-pink-100" : "border-white/15 bg-white/5 text-slate-200 hover:border-pink-300/40 hover:text-pink-100"}`}>
              <Heart size={16} aria-hidden="true" className={quote.liked ? "fill-current" : ""} /> {quote.liked ? "Liked" : "Like quote"}
            </button>
            <button type="button" onClick={copyQuote} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200 transition hover:border-sky-300/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300">
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? "Copied" : "Copy quote"}
            </button>
          </div>
          <p className="mt-2 text-[10px] text-slate-500">Close to continue · your quote stays for today</p>
        </div>
      </section>
    </div>,
    document.body,
  );
}
