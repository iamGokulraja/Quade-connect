import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";

// India date (the workday is 08:30 - 17:30 IST)
export const istDate = (offset = 0) => {
  const d = new Date(Date.now() + 5.5 * 3600e3 + offset * 864e5);
  return d.toISOString().slice(0, 10);
};

const one = async (q) => { const { data, error } = await q; if (error) throw error; return data; };

async function withRows(plans) {
  if (!plans.length) return [];
  const rows = await one(supabase.from("worklog_rows").select("*").in("plan_id", plans.map((p) => p.id)).order("position"));
  return plans.map((p) => ({ ...p, rows: rows.filter((r) => r.plan_id === p.id) }));
}

export const useMyPlan = (userId, date) => useQuery({
  queryKey: ["worklog", "mine", userId, date],
  enabled: !!userId,
  retry: false,
  queryFn: async () => {
    const plans = await one(supabase.from("worklog_plans").select("*").eq("user_id", userId).eq("plan_date", date));
    return (await withRows(plans))[0] || null;
  },
});

// the latest earlier day I planned (for "Copy yesterday")
export const usePreviousPlan = (userId) => useQuery({
  queryKey: ["worklog", "previous", userId],
  enabled: !!userId,
  retry: false,
  queryFn: async () => {
    const plans = await one(supabase.from("worklog_plans").select("*").eq("user_id", userId).lt("plan_date", istDate()).order("plan_date", { ascending: false }).limit(1));
    return (await withRows(plans))[0] || null;
  },
});

export const useCarryForward = (enabled) => useQuery({
  queryKey: ["worklog", "carry"],
  enabled,
  retry: false,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("worklog_carry_forward");
    if (error) throw error;
    return data || [];
  },
});

// tasks assigned to me that are still open (quick-pick in the sheet)
export const useMyOpenTasks = (userId) => useQuery({
  queryKey: ["worklog", "tasks", userId],
  enabled: !!userId,
  retry: false,
  queryFn: () => one(supabase.from("tasks").select("id, title, project_id").eq("assigned_to", userId).neq("status", "completed").limit(300)),
});

// the people who report to me (so "not submitted yet" can be shown)
export const useMyReports = (me) => useQuery({
  queryKey: ["worklog", "reports", me?.id],
  enabled: !!me && ["team_lead", "project_manager"].includes(me.role),
  retry: false,
  queryFn: async () => {
    if (me.role === "project_manager") {
      return (await one(supabase.from("project_manager_team_leads").select("team_lead_id").eq("project_manager_id", me.id))).map((r) => r.team_lead_id);
    }
    const teams = await one(supabase.from("teams").select("id").eq("team_lead_id", me.id));
    if (!teams.length) return [];
    const m = await one(supabase.from("team_members").select("employee_id").in("team_id", teams.map((t) => t.id)));
    return [...new Set(m.map((x) => x.employee_id))];
  },
});

// submitted plans of my reports on one day (the database only returns what I am allowed to see)
export const useTeamPlans = (me, date) => useQuery({
  queryKey: ["worklog", "team", me?.id, date],
  enabled: !!me,
  retry: false,
  refetchInterval: 60 * 1000,
  queryFn: async () => {
    const plans = await one(supabase.from("worklog_plans").select("*").eq("plan_date", date).neq("user_id", me.id).order("submitted_at"));
    return withRows(plans);
  },
});

export function useWorklogMutations() {
  const client = useQueryClient();
  const done = () => { client.invalidateQueries({ queryKey: ["worklog"] }); client.invalidateQueries({ queryKey: ["work-notifications"] }); };
  const call = async (fn, args) => { const { data, error } = await supabase.rpc(fn, args); if (error) throw error; return data; };
  return {
    savePlan: useMutation({ mutationFn: ({ date, rows, submit }) => call("worklog_save_plan", { p_date: date, p_rows: rows, p_submit: !!submit }), onSuccess: done }),
    sendPulse: useMutation({ mutationFn: ({ date, items, energy }) => call("worklog_send_pulse", { p_date: date, p_done: items, p_energy: energy || null }), onSuccess: done }),
    acknowledge: useMutation({ mutationFn: ({ plan, comment }) => call("worklog_acknowledge", { p_plan: plan, p_comment: comment || null }), onSuccess: done }),
  };
}
