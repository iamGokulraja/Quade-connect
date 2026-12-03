import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";

// Days from today until a date (negative = past).
export const daysUntil = (d) => (d ? Math.round((new Date(`${d}T00:00:00`) - new Date(new Date().toDateString())) / 864e5) : null);
export const dueText = (d) => {
  const n = daysUntil(d);
  if (n === null) return "No due date";
  if (n < 0) return `${-n} day${n === -1 ? "" : "s"} overdue`;
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  return `Due in ${n} days`;
};

// The client's own project requests.
export function useClientRequests() {
  return useQuery({
    queryKey: ["client-requests"],
    queryFn: async () => {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("Unable to identify your account.");
      const { data, error } = await supabase.from("client_project_requests").select("*").eq("created_by", user.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });
}

// Live progress of the requests that were accepted (counts and approved file names only).
export function useClientOverview() {
  return useQuery({
    queryKey: ["client-overview"], retry: false, refetchInterval: 60 * 1000,
    queryFn: async () => { const { data, error } = await supabase.rpc("client_project_overview"); if (error) throw error; return data || []; },
  });
}

// Request id -> live progress
export const overviewById = (rows = []) => Object.fromEntries(rows.map((o) => [o.request_id, o]));
