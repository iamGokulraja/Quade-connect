import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";

// Roles HR may switch between from the People page. Admin and HR accounts and clients are never changed here.
export const SWITCHABLE_ROLES = [
  { value: "employee", label: "Employee" },
  { value: "team_lead", label: "Team Lead" },
  { value: "project_manager", label: "Project Manager" },
  { value: "qc", label: "QC (Quality Control)" },
];

// Calls an Edge Function and turns failures into readable messages.
export async function callEdge(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let msg = error.message;
    try {
      const j = await error.context?.json?.();
      if (j?.error) msg = j.error;
    } catch { /* keep the generic message */ }
    if (/failed to send|fetch|not found|404/i.test(msg) && !/account|e-mail/i.test(msg)) {
      msg = `Could not reach the "${name}" service. Deploy the function in Supabase (supabase functions deploy ${name} --no-verify-jwt) and try again.`;
    }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

// Accounts created from an uploaded sheet (HR and Admin can see this log).
export const useRecentImports = () =>
  useQuery({
    queryKey: ["recent-imports"],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_audit_log").select("id, target_email, created_at, details").eq("action", "bulk_created").order("created_at", { ascending: false }).limit(15);
      if (error) throw error;
      return data || [];
    },
  });

export function useRefreshPeople() {
  const client = useQueryClient();
  return () => ["recent-imports", "org-directory", "people", "person-details", "me"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
}
