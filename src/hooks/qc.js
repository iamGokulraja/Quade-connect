import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";
import { DEFAULT_QC_FORMULA } from "../lib/qcFormula";

// ---- Existing exports preserved for backward compatibility ----
export const GRADES = ["A+", "A", "B", "C", "D"];
export const GRADE_STYLE = {
  "A+": "border-emerald-600/50 bg-emerald-700/25 text-emerald-200",
  A: "border-green-500/40 bg-green-500/15 text-green-300",
  B: "border-yellow-500/40 bg-yellow-500/15 text-yellow-300",
  C: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  D: "border-red-500/40 bg-red-500/15 text-red-300",
};
export const REVIEW_STATUSES = [
  { key: "awaiting", label: "Awaiting QC", tone: "amber" },
  { key: "under_review", label: "Under QC review", tone: "blue" },
  { key: "approved", label: "QC approved", tone: "green" },
  { key: "rework", label: "Needs rework", tone: "red" },
];
const table = (name, key, build = (q) => q) => () =>
  useQuery({
    queryKey: [key],
    queryFn: async () => {
      const { data, error } = await build(supabase.from(name).select("*"));
      if (error) throw error;
      return data || [];
    },
  });

export const useGrades = table("qc_grades", "qc-grades");
export const useGradeHistory = table("qc_grade_history", "qc-grade-history", (q) => q.order("changed_at", { ascending: false }).limit(500));
export const useStaff = () =>
  useQuery({
    queryKey: ["qc-staff"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, role, is_active, employee_code, department, designation")
        .in("role", ["employee", "team_lead", "project_manager", "qc"])
        .order("full_name");
      if (error) throw error;
      return data || [];
    },
  });

// ---- New QC Management System Hooks ----
export const useQcFormulaVersions = () =>
  useQuery({
    queryKey: ["qc-formula-versions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("qc_formula_versions")
        .select("*")
        .order("version_number", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

export const useActiveQcFormula = () => {
  const q = useQcFormulaVersions();
  const active = (q.data || []).find((f) => f.is_active) || (q.data || [])[0] || DEFAULT_QC_FORMULA;
  return { ...q, active };
};

export const useQcProjectAssignments = table("qc_project_assignments", "qc-project-assignments");

export const useQcDrawings = (projectId = null) =>
  useQuery({
    queryKey: ["qc-drawings", projectId || "all"],
    queryFn: async () => {
      let q = supabase.from("qc_drawings").select("*").order("created_at", { ascending: false });
      if (projectId) q = q.eq("project_id", projectId);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });

export const useQcPdfs = (projectId = null, drawingId = null) =>
  useQuery({
    queryKey: ["qc-pdfs", projectId || "all", drawingId || "all"],
    queryFn: async () => {
      let q = supabase.from("qc_pdfs").select("*").order("updated_at", { ascending: false });
      if (projectId) q = q.eq("project_id", projectId);
      if (drawingId) q = q.eq("drawing_id", drawingId);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });

export const useQcRevisions = (pdfId = null) =>
  useQuery({
    queryKey: ["qc-revisions", pdfId || "all"],
    queryFn: async () => {
      let q = supabase.from("qc_pdf_revisions").select("*").order("revision_number", { ascending: false });
      if (pdfId) q = q.eq("pdf_id", pdfId);
      const { data, error } = await q.limit(1000);
      if (error) throw error;
      return data || [];
    },
  });

export const useQcPdfReviews = (projectId = null) =>
  useQuery({
    queryKey: ["qc-pdf-reviews", projectId || "all"],
    queryFn: async () => {
      let q = supabase.from("qc_pdf_reviews").select("*").order("updated_at", { ascending: false });
      if (projectId) q = q.eq("project_id", projectId);
      const { data, error } = await q.limit(2000);
      if (error) throw error;
      return data || [];
    },
  });

export const useQcMonthlyProjectGrades = (month = null) =>
  useQuery({
    queryKey: ["qc-monthly-project-grades", month || "all"],
    queryFn: async () => {
      let q = supabase.from("qc_monthly_project_grades").select("*").order("reporting_month", { ascending: false });
      if (month) q = q.eq("reporting_month", month);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });

export const useQcMonthlyOverallGrades = () =>
  useQuery({
    queryKey: ["qc-monthly-overall-grades"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("qc_monthly_overall_grades")
        .select("*")
        .order("reporting_month", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

// ---- Mutations ----
export function useQcMutations() {
  const client = useQueryClient();
  const inv = (...keys) => keys.forEach((k) => client.invalidateQueries({ queryKey: [k] }));

  const createDrawing = useMutation({
    mutationFn: async (payload) => {
      const { data, error } = await supabase.from("qc_drawings").insert(payload).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("qc-drawings"),
  });

  const createPdf = useMutation({
    mutationFn: async ({ project_id, drawing_id, file_name, description, assigned_engineer_id, assigned_qc_id, created_by, task_id }) => {
      const { data, error } = await supabase
        .from("qc_pdfs")
        .insert({ project_id, drawing_id, file_name, description, assigned_engineer_id, assigned_qc_id, created_by, task_id: task_id || null })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("qc-pdfs"),
  });

  const submitRevision = useMutation({
    mutationFn: async (params) => {
      const { data, error } = await supabase.rpc("qc_submit_revision", {
        p_pdf_id: params.pdf_id,
        p_revision_code: params.revision_code,
        p_page_count: Number(params.page_count),
        p_storage_path: params.storage_path || null,
        p_file_size: params.file_size || null,
        p_rework_notes: params.rework_notes || null,
        p_assigned_engineer_id: params.assigned_engineer_id || null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("qc-revisions", "qc-pdfs", "qc-notifications", "qc-audit-logs"),
  });

  const savePdfReview = useMutation({
    mutationFn: async (params) => {
      const { data, error } = await supabase.rpc("qc_save_pdf_review", {
        p_revision_id: params.revision_id,
        p_page_count: Number(params.page_count),
        p_rfi: Number(params.rfi_conflict_errors || 0),
        p_dm: Number(params.drawing_mismatch_errors || 0),
        p_rep: Number(params.repeated_errors || 0),
        p_arch: Number(params.arch_drawing_mismatch_errors || 0),
        p_const: Number(params.construction_errors || 0),
        p_spec: Number(params.spec_mismatch_errors || 0),
        p_typ: Number(params.typical_errors || 0),
        p_status: params.status,
        p_remarks: params.remarks || null,
        p_marked_up_path: params.marked_up_path || null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async (_data, vars) => {
      if (vars?.status && vars.status !== "draft") {
        const monthDate = `${new Date().toISOString().slice(0, 7)}-01`;
        try { await supabase.rpc("qc_calculate_monthly_grades", { p_month: monthDate }); } catch { /* the review is already saved; monthly grades are also refreshed by the database */ }
      }
      inv("qc-pdf-reviews", "qc-revisions", "qc-pdfs", "qc-notifications", "qc-audit-logs", "qc-monthly-project-grades", "qc-monthly-overall-grades");
    },
  });

  const calculateMonthlyQc = useMutation({
    mutationFn: async (monthDate) => {
      const { data, error } = await supabase.rpc("qc_calculate_monthly_grades", { p_month: monthDate });
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("qc-monthly-project-grades", "qc-monthly-overall-grades", "qc-audit-logs"),
  });

  const lockMonthlyQc = useMutation({
    mutationFn: async ({ monthDate, lock }) => {
      const { error } = await supabase.rpc("qc_lock_monthly_report", { p_month: monthDate, p_lock: lock });
      if (error) throw error;
    },
    onSuccess: () => inv("qc-monthly-project-grades", "qc-monthly-overall-grades", "qc-audit-logs"),
  });

  const createFormulaVersion = useMutation({
    mutationFn: async (p) => {
      const { data, error } = await supabase.rpc("qc_create_formula_version", {
        p_name: p.name,
        p_basic_categories: p.basic_categories,
        p_critical_categories: p.critical_categories,
        p_basic_weight: Number(p.basic_weight),
        p_critical_weight: Number(p.critical_weight),
        p_density_method: p.density_method,
        p_density_scale_max: Number(p.density_scale_max),
        p_decimal_precision: Number(p.decimal_precision),
        p_grade_thresholds: p.grade_thresholds,
        p_grade_score_map: p.grade_score_map,
        p_project_agg_method: p.project_agg_method,
        p_revision_month_rule: p.revision_month_rule,
        p_change_reason: p.change_reason,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("qc-formula-versions", "qc-audit-logs"),
  });

  const restoreFormulaVersion = useMutation({
    mutationFn: async ({ versionId, reason }) => {
      const { data, error } = await supabase.rpc("qc_restore_formula_version", {
        p_version_id: versionId,
        p_reason: reason || "Restored previous formula version",
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("qc-formula-versions", "qc-audit-logs"),
  });

  const assignQcProject = useMutation({
    mutationFn: async ({ project_id, qc_user_id, qc_role, assigned_by }) => {
      const { data, error } = await supabase
        .from("qc_project_assignments")
        .upsert({ project_id, qc_user_id, qc_role, assigned_by }, { onConflict: "project_id,qc_user_id" })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => inv("qc-project-assignments"),
  });

  return {
    createDrawing,
    createPdf,
    submitRevision,
    savePdfReview,
    calculateMonthlyQc,
    lockMonthlyQc,
    createFormulaVersion,
    restoreFormulaVersion,
    assignQcProject,
  };
}
