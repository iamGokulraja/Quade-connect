import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Heart, LoaderCircle, Quote, Sparkles } from "lucide-react";
import { useState } from "react";
import { getDailyQuote, setDailyQuoteLiked } from "../../lib/dailyQuoteApi";
import toast from "../../lib/toast";

export default function DailyQuoteCard({ employeeId }) {
  const client = useQueryClient();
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
    onSuccess: (quote) => client.setQueryData(["daily-quote", employeeId], quote),
    onSettled: () => client.invalidateQueries({ queryKey: ["daily-quote", employeeId] }),
  });

  const copyQuote = async () => {
    const quote = quoteQuery.data;
    if (!quote) return;
    const text = `“${quote.quote_text}” — ${quote.author}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      toast.success("Quote copied.");
    } catch {
      toast.error("Clipboard access is unavailable in this browser.");
    }
  };

  const quote = quoteQuery.data;
  const dateLabel = quote?.quote_date
    ? new Date(`${quote.quote_date}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
    : "Today's note";

  return (
    <section aria-labelledby="daily-quote-title" className="relative mb-7 overflow-hidden rounded-3xl border border-sky-400/20 bg-gradient-to-br from-[#172B4A] via-[#142039] to-[#10182B] shadow-[0_16px_45px_rgba(2,8,23,0.28)]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 h-52 w-52 rounded-full bg-cyan-400/10 blur-3xl" />
      <div className="relative grid gap-5 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-8">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-sky-300">
            <span className="grid h-8 w-8 place-items-center rounded-xl border border-sky-300/20 bg-sky-300/10"><Sparkles size={15} aria-hidden="true" /></span>
            <span id="daily-quote-title">Daily inspiration</span>
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] tracking-wide text-slate-300">{dateLabel}</span>
          </div>

          {quoteQuery.isPending ? (
            <div role="status" className="mt-5 flex items-center gap-2 text-sm text-slate-300"><LoaderCircle size={16} className="animate-spin" />Finding today's quote…</div>
          ) : quoteQuery.isError ? (
            <div role="alert" className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-sm text-amber-100">
              Today's quote is temporarily unavailable. It will appear here when the connection is restored.
              <button type="button" onClick={() => quoteQuery.refetch()} className="ml-2 font-semibold underline underline-offset-2 hover:text-white">Try again</button>
            </div>
          ) : (
            <>
              <div className="mt-5 flex gap-3 sm:gap-4">
                <Quote size={23} aria-hidden="true" className="mt-1 shrink-0 rotate-180 text-sky-300/80" />
                <blockquote className="max-w-4xl text-xl font-semibold leading-relaxed tracking-tight text-white sm:text-2xl lg:text-[1.7rem]">
                  {quote.quote_text}
                </blockquote>
              </div>
              <p className="mt-4 pl-9 text-sm font-medium text-slate-300 sm:pl-10">{quote.author}</p>
              <p className="mt-2 pl-9 text-[11px] text-slate-500 sm:pl-10">Source: {quote.source}</p>
            </>
          )}
        </div>

        {quote && !quoteQuery.isError && (
          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4 lg:border-0 lg:pt-0">
            <button
              type="button"
              onClick={() => likeMutation.mutate({ quoteDate: quote.quote_date, liked: !quote.liked })}
              disabled={likeMutation.isPending}
              aria-pressed={quote.liked}
              aria-label={quote.liked ? "Unlike today's quote" : "Like today's quote"}
              className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-300/70 disabled:opacity-60 ${quote.liked ? "border-pink-300/40 bg-pink-400/15 text-pink-200" : "border-white/15 bg-white/5 text-slate-200 hover:border-pink-300/40 hover:bg-pink-400/10 hover:text-pink-100"}`}
            >
              <Heart size={16} aria-hidden="true" className={quote.liked ? "fill-current" : ""} />
              {quote.liked ? "Liked" : "Like"}
            </button>
            <button
              type="button"
              onClick={copyQuote}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 text-sm font-semibold text-slate-200 transition hover:border-sky-300/40 hover:bg-sky-300/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/70"
            >
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copied ? "Copied" : "Copy quote"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
