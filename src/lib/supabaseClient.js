import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
// Address of the FastAPI backend (see backend/). When set, all database requests go through it.
const apiUrl = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

// True when the .env file is missing or incomplete (main.jsx then shows a clear message).
export const configMissing = !url || !key;

// Database calls (tables + RPC = /rest/v1/*) are sent to FastAPI, which forwards them to Supabase with the
// user's own token so Row Level Security still applies. Auth, Storage, Realtime and Edge Functions stay direct.
export function routeFetch(base, api) {
  const prefix = `${base}/rest/v1/`;
  return (input, init) => {
    const target = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (api && target.startsWith(prefix)) {
      const rewritten = `${api}/api/rest/v1/${target.slice(prefix.length)}`;
      return fetch(input instanceof Request ? new Request(rewritten, input) : rewritten, init);
    }
    return fetch(input, init);
  };
}

// Placeholder values keep the app from crashing on import; nothing is called when config is missing.
const base = (url || "http://localhost").replace(/\/+$/, "");
export const supabase = createClient(base, key || "missing-key", {
  global: { fetch: routeFetch(base, apiUrl) },
});
