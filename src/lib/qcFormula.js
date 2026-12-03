// Pure QC & KPI calculation utilities — mirrors database-side Supabase formulas exactly.

export const ERROR_CATEGORIES = [
  { key: "rfi_conflict_errors", label: "RFI Conflict Error", defaultClass: "basic" },
  { key: "drawing_mismatch_errors", label: "Drawing Mismatch", defaultClass: "basic" },
  { key: "repeated_errors", label: "Repeated Error", defaultClass: "critical" },
  { key: "arch_drawing_mismatch_errors", label: "Arch Drawing Mismatch", defaultClass: "critical" },
  { key: "construction_errors", label: "Construction Error", defaultClass: "critical" },
  { key: "spec_mismatch_errors", label: "Spec Mismatch Error", defaultClass: "critical" },
  { key: "typical_errors", label: "Typical Errors", defaultClass: "critical" },
];

export const DEFAULT_QC_FORMULA = {
  version_number: 1,
  name: "QUADE QC Operating Model v1.0 (Default)",
  basic_categories: ["rfi_conflict_errors", "drawing_mismatch_errors"],
  critical_categories: [
    "repeated_errors",
    "arch_drawing_mismatch_errors",
    "construction_errors",
    "spec_mismatch_errors",
    "typical_errors",
  ],
  basic_weight: 1,
  critical_weight: 3,
  density_method: "standard", // 'standard' | 'normalized_0_1'
  density_scale_max: 4.0,
  decimal_precision: 2,
  grade_thresholds: {
    a_plus_max: 0.5,
    a_max: 1.0,
    b_max: 2.0,
    c_max: 4.0,
  },
  grade_score_map: { "A+": 100, A: 90, B: 75, C: 55, D: 35 },
  project_agg_method: "equal_average",
  revision_month_rule: "latest_approved",
};

export const QC_GRADES = ["A+", "A", "B", "C", "D"];

// Grade colors per specification: A+ Dark Green, A Green, B Yellow, C Orange, D Red
export const QC_GRADE_STYLE = {
  "A+": "border-emerald-600/50 bg-emerald-700/25 text-emerald-200",
  A: "border-green-500/40 bg-green-500/15 text-green-300",
  B: "border-yellow-500/40 bg-yellow-500/15 text-yellow-300",
  C: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  D: "border-red-500/40 bg-red-500/15 text-red-300",
};

export const QC_GRADE_BAR = {
  "A+": "bg-emerald-600",
  A: "bg-green-500",
  B: "bg-yellow-500",
  C: "bg-orange-500",
  D: "bg-red-500",
};

export const QC_GRADE_MEANING = {
  "A+": "Excellent",
  A: "Good",
  B: "Average",
  C: "Low",
  D: "Unacceptable",
};

export const REVISION_STATUS_LABEL = {
  pending: "Pending QC",
  in_progress: "In Progress",
  reviewed: "Reviewed",
  rework_requested: "Rework Requested",
  rework_submitted: "Rework Submitted",
  re_review: "Re-review Pending",
  approved: "Approved",
};

export const REVISION_STATUS_STYLE = {
  pending: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  in_progress: "border-blue-500/30 bg-blue-500/15 text-blue-300",
  reviewed: "border-sky-500/30 bg-sky-500/15 text-sky-300",
  rework_requested: "border-red-500/30 bg-red-500/15 text-red-300",
  rework_submitted: "border-violet-500/30 bg-violet-500/15 text-violet-300",
  re_review: "border-orange-500/30 bg-orange-500/15 text-orange-300",
  approved: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
};

export function validateNonNegativeInt(val) {
  if (val === "" || val === null || val === undefined) {
    return { valid: true, value: 0 };
  }
  const str = String(val).trim();
  if (!/^\d+$/.test(str)) {
    return { valid: false, value: 0, error: "Only whole non-negative integers (0, 1, 2...) are allowed." };
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < 0) {
    return { valid: false, value: 0, error: "Invalid integer value." };
  }
  return { valid: true, value: num };
}

export function roundTo(num, precision = 2) {
  const factor = Math.pow(10, precision);
  return Math.round((Number(num) + Number.EPSILON) * factor) / factor;
}

export function gradeFromDensity(rawDensity, thresholds = DEFAULT_QC_FORMULA.grade_thresholds) {
  const ap = Number(thresholds?.a_plus_max ?? 0.5);
  const a = Number(thresholds?.a_max ?? 1.0);
  const b = Number(thresholds?.b_max ?? 2.0);
  const c = Number(thresholds?.c_max ?? 4.0);
  if (rawDensity <= ap) return "A+";
  if (rawDensity <= a) return "A";
  if (rawDensity <= b) return "B";
  if (rawDensity <= c) return "C";
  return "D";
}

export function formatThresholdRules(thresholds = DEFAULT_QC_FORMULA.grade_thresholds, precision = 2) {
  const fmt = (n) => Number(n).toFixed(precision);
  const ap = fmt(thresholds?.a_plus_max ?? 0.5);
  const a = fmt(thresholds?.a_max ?? 1.0);
  const b = fmt(thresholds?.b_max ?? 2.0);
  const c = fmt(thresholds?.c_max ?? 4.0);
  return [
    { grade: "A+", rule: `<= ${ap}`, meaning: "Excellent" },
    { grade: "A", rule: `> ${ap} and <= ${a}`, meaning: "Good" },
    { grade: "B", rule: `> ${a} and <= ${b}`, meaning: "Average" },
    { grade: "C", rule: `> ${b} and <= ${c}`, meaning: "Low" },
    { grade: "D", rule: `> ${c}`, meaning: "Unacceptable" },
  ];
}

export function calculatePdfMetrics({ pageCount, counts = {}, formula = DEFAULT_QC_FORMULA }) {
  const pages = Number(pageCount);
  if (!Number.isInteger(pages) || pages <= 0) {
    return { valid: false, error: "Total PDF pages must be a whole number greater than 0." };
  }

  const normalized = {};
  for (const cat of ERROR_CATEGORIES) {
    const check = validateNonNegativeInt(counts[cat.key]);
    if (!check.valid) {
      return { valid: false, error: `${cat.label}: ${check.error}` };
    }
    normalized[cat.key] = check.value;
  }

  const basicCats = formula?.basic_categories?.length
    ? formula.basic_categories
    : DEFAULT_QC_FORMULA.basic_categories;
  const critCats = formula?.critical_categories?.length
    ? formula.critical_categories
    : DEFAULT_QC_FORMULA.critical_categories;

  const basicErrors = basicCats.reduce((sum, k) => sum + (normalized[k] || 0), 0);
  const criticalErrors = critCats.reduce((sum, k) => sum + (normalized[k] || 0), 0);
  const basicWeight = Number(formula?.basic_weight ?? 1);
  const criticalWeight = Number(formula?.critical_weight ?? 3);
  const precision = Number(formula?.decimal_precision ?? 2);

  const rawDensity = roundTo(((basicErrors * basicWeight) + (criticalErrors * criticalWeight)) / pages, precision);
  let errorDensity = rawDensity;
  if (formula?.density_method === "normalized_0_1") {
    const scaleMax = Math.max(Number(formula?.density_scale_max ?? 4.0), 0.0001);
    errorDensity = roundTo(Math.min(1, rawDensity / scaleMax), precision);
  }

  const qualityGrade = gradeFromDensity(rawDensity, formula?.grade_thresholds);

  return {
    valid: true,
    pageCount: pages,
    counts: normalized,
    basicErrors,
    criticalErrors,
    rawDensity,
    errorDensity,
    qualityGrade,
  };
}

const GRADE_RANK = { "A+": 5, A: 4, B: 3, C: 2, D: 1 };

export function compareRevisions(prevReview, currReview) {
  if (!prevReview || !currReview) return null;
  const prevDensity = Number(prevReview.error_density ?? 0);
  const currDensity = Number(currReview.error_density ?? 0);
  const densityDelta = roundTo(currDensity - prevDensity, 2);
  const basicDelta = Number(currReview.basic_errors ?? 0) - Number(prevReview.basic_errors ?? 0);
  const criticalDelta = Number(currReview.critical_errors ?? 0) - Number(prevReview.critical_errors ?? 0);

  let status = "Unchanged";
  if (densityDelta < 0 || (GRADE_RANK[currReview.quality_grade] || 0) > (GRADE_RANK[prevReview.quality_grade] || 0)) {
    status = "Improved";
  } else if (densityDelta > 0 || (GRADE_RANK[currReview.quality_grade] || 0) < (GRADE_RANK[prevReview.quality_grade] || 0)) {
    status = "Deteriorated";
  }

  const recurringCategories = ERROR_CATEGORIES
    .filter((c) => Number(prevReview[c.key] || 0) > 0 && Number(currReview[c.key] || 0) > 0)
    .map((c) => c.label);

  return {
    prevDensity,
    currDensity,
    densityDelta,
    prevGrade: prevReview.quality_grade,
    currGrade: currReview.quality_grade,
    basicDelta,
    criticalDelta,
    status,
    recurringCategories,
  };
}

export function scoreToQcGrade(score) {
  const s = Number(score);
  if (s >= 95) return "A+";
  if (s >= 82.5) return "A";
  if (s >= 65) return "B";
  if (s >= 45) return "C";
  return "D";
}

// ---- KPI helpers ----
export const KPI_RATING_STYLE = {
  Outstanding: "border-emerald-500/40 bg-emerald-600/20 text-emerald-200",
  Excellent: "border-green-500/40 bg-green-500/15 text-green-300",
  Good: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  "Needs Improvement": "border-amber-500/40 bg-amber-500/15 text-amber-300",
  "At Risk": "border-red-500/40 bg-red-500/15 text-red-300",
};

export function getKpiRating(score, thresholds = {}) {
  if (score === null || score === undefined) return "Insufficient Data";
  const s = Number(score);
  if (s >= Number(thresholds.outstanding_min ?? 90)) return "Outstanding";
  if (s >= Number(thresholds.excellent_min ?? 80)) return "Excellent";
  if (s >= Number(thresholds.good_min ?? 70)) return "Good";
  if (s >= Number(thresholds.needs_improvement_min ?? 60)) return "Needs Improvement";
  return "At Risk";
}

export function calculateKpiComposite(scores, weights, mode = "redistribute", thresholds = {}) {
  const keys = ["attendance", "ontime", "task_delivery", "drawing_quality", "ownership"];
  const missing = keys.filter((k) => scores[k] === null || scores[k] === undefined);
  const activeWeightSum = keys.reduce((s, k) => s + (missing.includes(k) ? 0 : Number(weights[k] || 0)), 0);

  if (activeWeightSum <= 0) {
    return { overallKpi: null, rating: "Insufficient Data", effectiveWeights: {}, missingComponents: missing, insufficientData: true };
  }

  const effectiveWeights = {};
  let overall = 0;
  for (const k of keys) {
    const w = Number(weights[k] || 0);
    if (mode === "redistribute") {
      const ew = missing.includes(k) ? 0 : roundTo((w / activeWeightSum) * 100, 2);
      effectiveWeights[k] = ew;
      if (!missing.includes(k)) overall += Number(scores[k]) * (w / activeWeightSum);
    } else {
      effectiveWeights[k] = w;
      overall += Number(scores[k] || 0) * (w / 100);
    }
  }
  const overallKpi = roundTo(Math.min(100, Math.max(0, overall)), 2);
  return {
    overallKpi,
    rating: getKpiRating(overallKpi, thresholds),
    effectiveWeights,
    missingComponents: missing,
    insufficientData: false,
  };
}
