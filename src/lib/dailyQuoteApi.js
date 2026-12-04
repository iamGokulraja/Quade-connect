import { supabase } from "./supabaseClient";

const apiBase = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

async function dailyQuoteRequest(path, options = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Sign in again to load your daily quote.");

  const response = await fetch(`${apiBase}/api/daily-quote${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.detail || payload.message || "Your daily quote could not be loaded.");
  return payload;
}

export const getDailyQuote = () => dailyQuoteRequest("");

export const setDailyQuoteLiked = (quoteDate, liked) => dailyQuoteRequest("/like", {
  method: "PATCH",
  body: JSON.stringify({ quote_date: quoteDate, liked }),
});

export const setDailyQuoteDismissed = (quoteDate, dismissed = true) => dailyQuoteRequest("/dismiss", {
  method: "PATCH",
  body: JSON.stringify({ quote_date: quoteDate, dismissed }),
});
