import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";

export const DEFAULT_KPI_SETTINGS = {
  version_number: 1,
  attendance_weight: 15,
  ontime_weight: 10,
  task_delivery_weight: 30,
  drawing_quality_weight: 25,
  ownership_weight: 20,
  late_cutoff: "08:30",
  timezone: "Asia/Kolkata",
  grade_score_map: { "A+": 100, A: 90, B: 75, C: 55, D: 35 },
  rating_thresholds: { outstanding_min: 90, excellent_min: 80, good_min: 70, needs_improvement_min: 60 },
  task_priority_weights: { low: 1, medium: 2, high: 3, urgent: 4 },
  late_task_rules: { days_1_2: 0.75, days_3_5: 0.5, days_over_5: 0.25 },
  external_blocker_excluded: true,
  min_expected_days: 3,
  min_tasks_required: 1,
  partial_month_enabled: true,
  missing_component_mode: "redistribute",
};

export const useKpiSettings = () =>
  useQuery({
    queryKey: ["kpi-settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("kpi_settings")
        .select("*")
        .order("version_number", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

export const useActiveKpiSettings = () => {
  const q = useKpiSettings();
  const active = (q.data || []).find((s) => s.is_active) || (q.data || [])[0] || DEFAULT_KPI_SETTINGS;
  return { ...q, active };
};

export const useKpiHolidays = () =>
  useQuery({
    queryKey: ["kpi-holidays"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("kpi_holidays")
        .select("*")
        .order("holiday_date", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

export const useKpiMonthlyScores = (monthDate = null) =>
  useQuery({
    queryKey: ["kpi-monthly-scores", monthDate || "all"],
    queryFn: async () => {
      let q = supabase.from("kpi_monthly_scores").select("*").order("reporting_month", { ascending: false });
      if (monthDate) q = q.eq("reporting_month", monthDate);
      const { data, error } = await q.limit(2000);
      if (error) throw error;
      return data || [];
    },
  });

export const useMyKpiHistory = (userId) =>
  useQuery({
    queryKey: ["kpi-my-history", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("kpi_monthly_scores")
        .select("*")
        .eq("user_id", userId)
        .order("reporting_month", { ascending: false })
        .limit(12);
      if (error) throw error;
      return data || [];
    },
  });

export const useKpiScoreDetails = (monthDate = null, userId = null) =>
  useQuery({
    queryKey: ["kpi-score-details", monthDate || "all", userId || "all"],
    queryFn: async () => {
      let q = supabase.from("kpi_score_details").select("*");
      if (monthDate) q = q.eq("reporting_month", monthDate);
      if (userId) q = q.eq("user_id", userId);
      const { data, error } = await q.limit(5000);
      if (error) throw error;
      return data || [];
    },
  });

export function useKpiMutations() {
  const client = useQueryClient();
  const inv = (...keys) => keys.forEach((k) => client.invalidateQueries({ queryKey: [k] }));

  const calculateMonth = useMutation({
    mutationFn: async ({ monthDate, userId = null }) => {
      const { data, error } = await supabase.rpc("kpi_calculate_month", {
        p_month: monthDate,
        p_user_id: userId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("kpi-monthly-scores", "kpi-my-history", "kpi-score-details"),
  });

  const lockMonth = useMutation({
    mutationFn: async ({ monthDate, lock }) => {
      const { error } = await supabase.rpc("kpi_lock_month", { p_month: monthDate, p_lock: lock });
      if (error) throw error;
    },
    onSuccess: () => inv("kpi-monthly-scores", "kpi-my-history"),
  });

  const saveSettings = useMutation({
    mutationFn: async (p) => {
      const { data, error } = await supabase.rpc("kpi_save_settings", {
        p_attendance_weight: Number(p.attendance_weight),
        p_ontime_weight: Number(p.ontime_weight),
        p_task_delivery_weight: Number(p.task_delivery_weight),
        p_drawing_quality_weight: Number(p.drawing_quality_weight),
        p_ownership_weight: Number(p.ownership_weight),
        p_late_cutoff: p.late_cutoff,
        p_grade_score_map: p.grade_score_map,
        p_rating_thresholds: p.rating_thresholds,
        p_task_priority_weights: p.task_priority_weights,
        p_late_task_rules: p.late_task_rules,
        p_external_blocker_excluded: Boolean(p.external_blocker_excluded),
        p_min_expected_days: Number(p.min_expected_days),
        p_min_tasks_required: Number(p.min_tasks_required),
        p_partial_month_enabled: Boolean(p.partial_month_enabled),
        p_missing_component_mode: p.missing_component_mode,
        p_change_reason: p.change_reason,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("kpi-settings"),
  });

  const restoreSettings = useMutation({
    mutationFn: async ({ versionId, reason }) => {
      const { data, error } = await supabase.rpc("kpi_restore_settings", {
        p_version_id: versionId,
        p_reason: reason || "Restored previous KPI settings",
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("kpi-settings"),
  });

  const addAdjustment = useMutation({
    mutationFn: async (payload) => {
      const { data, error } = await supabase.from("kpi_adjustments").insert(payload).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("kpi-adjustments", "kpi-monthly-scores"),
  });

  const addHoliday = useMutation({
    mutationFn: async (payload) => {
      const { data, error } = await supabase.from("kpi_holidays").upsert(payload).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("kpi-holidays"),
  });

  const deleteHoliday = useMutation({
    mutationFn: async (holidayDate) => {
      const { error } = await supabase.from("kpi_holidays").delete().eq("holiday_date", holidayDate);
      if (error) throw error;
    },
    onSuccess: () => inv("kpi-holidays"),
  });

  return {
    calculateMonth,
    lockMonth,
    saveSettings,
    restoreSettings,
    addAdjustment,
    addHoliday,
    deleteHoliday,
  };
}
