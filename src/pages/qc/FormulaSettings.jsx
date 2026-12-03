import { useEffect, useMemo, useState } from "react";
import { Save, RotateCcw, Calculator, History, ShieldAlert } from "lucide-react";
import { Page, Card, Loading, Field, inputCls, btnPrimary, btnGhost } from "../../components/ui";
import { useMe, usePeople, personName } from "../../hooks/queries";
import { useActiveQcFormula, useQcMutations } from "../../hooks/qc";
import {
  ERROR_CATEGORIES, calculatePdfMetrics, formatThresholdRules, QC_GRADE_STYLE,
} from "../../lib/qcFormula";
import toast from "../../lib/toast";

export default function FormulaSettings() {
  const { data: me } = useMe();
  const canEdit = ["qc", "admin"].includes(me?.role);
  const { data: peopleList = [], map: peopleMap = {} } = usePeople();
  const { active, data: versions = [], isLoading } = useActiveQcFormula();
  const { createFormulaVersion, restoreFormulaVersion } = useQcMutations();

  const [name, setName] = useState("");
  const [basicCats, setBasicCats] = useState(["rfi_conflict_errors", "drawing_mismatch_errors"]);
  const [basicWeight, setBasicWeight] = useState("1");
  const [criticalWeight, setCriticalWeight] = useState("3");
  const [densityMethod, setDensityMethod] = useState("standard");
  const [scaleMax, setScaleMax] = useState("4.0");
  const [precision, setPrecision] = useState("2");
  const [apMax, setApMax] = useState("0.5");
  const [aMax, setAMax] = useState("1.0");
  const [bMax, setBMax] = useState("2.0");
  const [cMax, setCMax] = useState("4.0");
  const [scoreMap, setScoreMap] = useState({ "A+": "100", A: "90", B: "75", C: "55", D: "35" });
  const [projectAgg, setProjectAgg] = useState("equal_average");
  const [revMonthRule, setRevMonthRule] = useState("latest_approved");
  const [reason, setReason] = useState("");

  // Live preview inputs
  const [previewPages, setPreviewPages] = useState("10");
  const [previewCounts, setPreviewCounts] = useState({
    rfi_conflict_errors: "2",
    drawing_mismatch_errors: "3",
    repeated_errors: "1",
    arch_drawing_mismatch_errors: "2",
    construction_errors: "1",
    spec_mismatch_errors: "0",
    typical_errors: "2",
  });

  useEffect(() => {
    if (!active) return;
    setName(active.name || "QUADE QC Formula");
    setBasicCats(active.basic_categories || ["rfi_conflict_errors", "drawing_mismatch_errors"]);
    setBasicWeight(String(active.basic_weight ?? 1));
    setCriticalWeight(String(active.critical_weight ?? 3));
    setDensityMethod(active.density_method || "standard");
    setScaleMax(String(active.density_scale_max ?? 4.0));
    setPrecision(String(active.decimal_precision ?? 2));
    setApMax(String(active.grade_thresholds?.a_plus_max ?? 0.5));
    setAMax(String(active.grade_thresholds?.a_max ?? 1.0));
    setBMax(String(active.grade_thresholds?.b_max ?? 2.0));
    setCMax(String(active.grade_thresholds?.c_max ?? 4.0));
    const sm = active.grade_score_map || { "A+": 100, A: 90, B: 75, C: 55, D: 35 };
    setScoreMap({ "A+": String(sm["A+"]), A: String(sm.A), B: String(sm.B), C: String(sm.C), D: String(sm.D) });
    setProjectAgg(active.project_agg_method || "equal_average");
    setRevMonthRule(active.revision_month_rule || "latest_approved");
  }, [active?.id]);

  const criticalCats = useMemo(
    () => ERROR_CATEGORIES.map((c) => c.key).filter((k) => !basicCats.includes(k)),
    [basicCats]
  );

  const draftFormula = useMemo(() => ({
    basic_categories: basicCats,
    critical_categories: criticalCats,
    basic_weight: Number(basicWeight || 0),
    critical_weight: Number(criticalWeight || 0),
    density_method: densityMethod,
    density_scale_max: Number(scaleMax || 4),
    decimal_precision: Number(precision || 2),
    grade_thresholds: {
      a_plus_max: Number(apMax),
      a_max: Number(aMax),
      b_max: Number(bMax),
      c_max: Number(cMax),
    },
    grade_score_map: {
      "A+": Number(scoreMap["A+"]),
      A: Number(scoreMap.A),
      B: Number(scoreMap.B),
      C: Number(scoreMap.C),
      D: Number(scoreMap.D),
    },
  }), [basicCats, criticalCats, basicWeight, criticalWeight, densityMethod, scaleMax, precision, apMax, aMax, bMax, cMax, scoreMap]);

  const thresholdsValid = Number(apMax) > 0 && Number(aMax) > Number(apMax) && Number(bMax) > Number(aMax) && Number(cMax) > Number(bMax);
  const boundaryRules = useMemo(() => formatThresholdRules(draftFormula.grade_thresholds, draftFormula.decimal_precision), [draftFormula]);
  const preview = useMemo(() => calculatePdfMetrics({ pageCount: previewPages, counts: previewCounts, formula: draftFormula }), [previewPages, previewCounts, draftFormula]);

  const toggleClass = (key) => {
    setBasicCats((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleSaveNewVersion = async (e) => {
    e.preventDefault();
    if (!thresholdsValid) {
      toast.error("Grade thresholds must be strictly increasing (A+ < A < B < C).");
      return;
    }
    if (!reason.trim()) {
      toast.error("Please provide a reason for this formula update.");
      return;
    }
    try {
      await createFormulaVersion.mutateAsync({
        name: name.trim() || `QC Formula v${(active?.version_number || 1) + 1}`,
        basic_categories: basicCats,
        critical_categories: criticalCats,
        basic_weight: Number(basicWeight),
        critical_weight: Number(criticalWeight),
        density_method: densityMethod,
        density_scale_max: Number(scaleMax),
        decimal_precision: Number(precision),
        grade_thresholds: {
          ...draftFormula.grade_thresholds,
          rules_description: boundaryRules.map((r) => `${r.grade}: ${r.rule}`).join(" | "),
        },
        grade_score_map: draftFormula.grade_score_map,
        project_agg_method: projectAgg,
        revision_month_rule: revMonthRule,
        change_reason: reason.trim(),
      });
      toast.success("New QC formula version created and activated. Historical reviews remain unchanged.");
      setReason("");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestore = async (v) => {
    try {
      await restoreFormulaVersion.mutateAsync({ versionId: v.id, reason: `Restored v${v.version_number} (${v.name})` });
      toast.success(`Restored Formula v${v.version_number}.`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Page
      eyebrow="Quality Control Configuration"
      title="QC Formula Settings"
      subtitle="Versioned formula weights, non-overlapping grade boundaries, and grade-to-score mappings. Historical reviews keep their original formula version."
    >
      {isLoading ? <Loading /> : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Editable Formula Configuration */}
          <form onSubmit={handleSaveNewVersion} className="space-y-6 xl:col-span-7">
            <Card title={`Active Formula Configuration (v${active?.version_number || 1})`} subtitle="Creating a new version preserves all historical QC review calculations.">
              <div className="space-y-5 p-5">
                <Field label="Formula Version Name">
                  <input className={inputCls} disabled={!canEdit} value={name} onChange={(e) => setName(e.target.value)} />
                </Field>

                {/* Category classification */}
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Error Category Classification (Click to toggle Basic / Critical)</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {ERROR_CATEGORIES.map((cat) => {
                      const isBasic = basicCats.includes(cat.key);
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => toggleClass(cat.key)}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${isBasic ? "border-sky-500/40 bg-sky-500/10 text-sky-200" : "border-orange-500/40 bg-orange-500/10 text-orange-200"}`}
                        >
                          <span>{cat.label}</span>
                          <span className="rounded-md bg-black/25 px-2 py-0.5 text-[11px] font-bold uppercase">
                            {isBasic ? "Basic" : "Critical"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Weights & Precision */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Field label="Basic Weight">
                    <input type="number" step="0.1" min="0" disabled={!canEdit} className={inputCls} value={basicWeight} onChange={(e) => setBasicWeight(e.target.value)} />
                  </Field>
                  <Field label="Critical Weight">
                    <input type="number" step="0.1" min="0" disabled={!canEdit} className={inputCls} value={criticalWeight} onChange={(e) => setCriticalWeight(e.target.value)} />
                  </Field>
                  <Field label="Decimal Precision">
                    <input type="number" min="0" max="6" step="1" disabled={!canEdit} className={inputCls} value={precision} onChange={(e) => setPrecision(e.target.value)} />
                  </Field>
                  <Field label="Density Method">
                    <select disabled={!canEdit} className={inputCls} value={densityMethod} onChange={(e) => setDensityMethod(e.target.value)}>
                      <option value="standard">Standard (Operating Model)</option>
                      <option value="normalized_0_1">0–1 Normalized (Opt-in)</option>
                    </select>
                  </Field>
                </div>

                {densityMethod === "normalized_0_1" && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <p className="font-semibold">Optional 0–1 Normalization Active</p>
                    <p className="mt-1">Original raw error density is always preserved. Normalized density = min(1, raw_density / scale_max).</p>
                    <div className="mt-2 max-w-xs">
                      <Field label="Normalization Scale Max">
                        <input type="number" step="0.1" min="0.5" disabled={!canEdit} className={inputCls} value={scaleMax} onChange={(e) => setScaleMax(e.target.value)} />
                      </Field>
                    </div>
                  </div>
                )}

                {/* Non-overlapping Grade Thresholds */}
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Non-Overlapping Grade Thresholds (Upper Bounds)</p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field label="A+ Max (<=)"><input type="number" step="0.1" disabled={!canEdit} className={inputCls} value={apMax} onChange={(e) => setApMax(e.target.value)} /></Field>
                    <Field label="A Max (<=)"><input type="number" step="0.1" disabled={!canEdit} className={inputCls} value={aMax} onChange={(e) => setAMax(e.target.value)} /></Field>
                    <Field label="B Max (<=)"><input type="number" step="0.1" disabled={!canEdit} className={inputCls} value={bMax} onChange={(e) => setBMax(e.target.value)} /></Field>
                    <Field label="C Max (<=)"><input type="number" step="0.1" disabled={!canEdit} className={inputCls} value={cMax} onChange={(e) => setCMax(e.target.value)} /></Field>
                  </div>
                  {!thresholdsValid && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-red-400"><ShieldAlert size={14} /> Thresholds must strictly increase: 0 &lt; A+ &lt; A &lt; B &lt; C.</p>
                  )}
                  <div className="mt-3 grid grid-cols-5 gap-2 text-center text-xs">
                    {boundaryRules.map((r) => (
                      <div key={r.grade} className={`rounded-xl border p-2 ${QC_GRADE_STYLE[r.grade]}`}>
                        <p className="font-bold">{r.grade}</p>
                        <p className="mt-0.5 text-[11px]">{r.rule}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Grade-to-Score Mapping */}
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Grade-to-Score Mapping (for Monthly Aggregation)</p>
                  <div className="grid grid-cols-5 gap-2">
                    {["A+", "A", "B", "C", "D"].map((g) => (
                      <Field key={g} label={`Grade ${g}`}>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          disabled={!canEdit}
                          className={inputCls}
                          value={scoreMap[g]}
                          onChange={(e) => setScoreMap((prev) => ({ ...prev, [g]: e.target.value }))}
                        />
                      </Field>
                    ))}
                  </div>
                </div>

                {/* Monthly Aggregation Rules */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Project Monthly Aggregation Method">
                    <select disabled={!canEdit} className={inputCls} value={projectAgg} onChange={(e) => setProjectAgg(e.target.value)}>
                      <option value="equal_average">Equal Weight per PDF (Default)</option>
                      <option value="page_weighted">Weighted by PDF Page Count</option>
                    </select>
                  </Field>
                  <Field label="Multiple Revisions in Same Month">
                    <select disabled={!canEdit} className={inputCls} value={revMonthRule} onChange={(e) => setRevMonthRule(e.target.value)}>
                      <option value="latest_approved">Latest Approved Review per PDF (Default)</option>
                      <option value="all_reviewed">Include All Reviewed Revisions</option>
                    </select>
                  </Field>
                </div>

                {canEdit && (
                  <>
                    <Field label="Reason for Modification (Audit Trail Required)">
                      <input className={inputCls} required placeholder="Explain why this new formula version is being created..." value={reason} onChange={(e) => setReason(e.target.value)} />
                    </Field>
                    <button type="submit" disabled={createFormulaVersion.isPending || !thresholdsValid} className={btnPrimary}>
                      <Save size={16} /> Create & Activate New Formula Version
                    </button>
                  </>
                )}
              </div>
            </Card>
          </form>

          {/* Right: Live Calculation Preview + Version History */}
          <div className="space-y-6 xl:col-span-5">
            <Card title="Live Calculation Preview" subtitle="Test your draft formula before activating it.">
              <div className="space-y-3 p-5">
                <Field label="Sample PDF Pages">
                  <input type="number" min="1" className={inputCls} value={previewPages} onChange={(e) => setPreviewPages(e.target.value)} />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  {ERROR_CATEGORIES.map((c) => (
                    <label key={c.key} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0D172A] px-2.5 py-1.5 text-xs">
                      <span className="truncate text-slate-300">{c.label}</span>
                      <input
                        type="number"
                        min="0"
                        className="w-14 rounded bg-[#111C32] px-1.5 py-0.5 text-right font-mono text-white"
                        value={previewCounts[c.key]}
                        onChange={(e) => setPreviewCounts((prev) => ({ ...prev, [c.key]: e.target.value }))}
                      />
                    </label>
                  ))}
                </div>
                {preview.valid ? (
                  <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4 text-center">
                    <div className="flex items-center justify-center gap-2 text-xs text-blue-200">
                      <Calculator size={14} /> Basic: <strong>{preview.basicErrors}</strong> · Critical: <strong>{preview.criticalErrors}</strong>
                    </div>
                    <p className="mt-2 font-mono text-2xl font-bold text-white">
                      Density: {preview.errorDensity.toFixed(draftFormula.decimal_precision)}
                      {densityMethod === "normalized_0_1" && <span className="ml-2 text-xs text-slate-400">(Raw: {preview.rawDensity})</span>}
                    </p>
                    <span className={`mt-2 inline-block rounded-lg border px-4 py-1 text-base font-extrabold ${QC_GRADE_STYLE[preview.qualityGrade]}`}>
                      Grade {preview.qualityGrade}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-red-400">{preview.error}</p>
                )}
              </div>
            </Card>

            <Card title={`Formula Version History (${versions.length})`} subtitle="Restore any previous approved version if authorized.">
              <div className="divide-y divide-slate-800">
                {versions.map((v) => (
                  <div key={v.id} className="p-4 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-white">v{v.version_number} — {v.name}</span>
                        {v.is_active && <span className="ml-2 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">ACTIVE</span>}
                      </div>
                      {canEdit && !v.is_active && (
                        <button onClick={() => handleRestore(v)} className={btnGhost + " !px-2.5 !py-1 !text-xs"}>
                          <RotateCcw size={12} /> Restore
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-slate-400">
                      Weights: Basic ×{v.basic_weight}, Critical ×{v.critical_weight} · Method: {v.density_method}
                    </p>
                    {v.change_reason && <p className="mt-1 text-slate-300">Reason: {v.change_reason}</p>}
                    <p className="mt-1 text-[11px] text-slate-500">
                      <History size={11} className="mr-1 inline" />
                      {personName(peopleMap, v.created_by)} · {new Date(v.created_at).toLocaleString("en-IN")}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </Page>
  );
}
