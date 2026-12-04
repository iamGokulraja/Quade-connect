import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  FileText, ZoomIn, ZoomOut, Maximize2, Download, Save, Send,
  RotateCcw, CheckCircle2, Upload, ArrowDownRight, ArrowUpRight, Minus, Plus, FolderTree,
} from "lucide-react";
import { Page, Card, Loading, Empty, Field, inputCls, btnPrimary, btnGhost } from "../../components/ui";
import { useMe, useProjects, usePeople, personName } from "../../hooks/queries";
import {
  useActiveQcFormula, useQcDrawings, useQcPdfs,
  useQcRevisions, useQcPdfReviews, useQcMutations,
} from "../../hooks/qc";
import { useSignedFileUrl } from "../../hooks/storage";
import PdfPicker from "../../components/qc/PdfPicker";
import RevisionTimeline from "../../components/qc/RevisionTimeline";
import { uploadWithProgress } from "../../lib/upload";
import {
  ERROR_CATEGORIES, calculatePdfMetrics, compareRevisions,
  QC_GRADE_STYLE, QC_GRADE_MEANING, REVISION_STATUS_LABEL, REVISION_STATUS_STYLE,
} from "../../lib/qcFormula";
import toast from "../../lib/toast";

const emptyCounts = () => Object.fromEntries(ERROR_CATEGORIES.map((c) => [c.key, "0"]));

export default function PdfReview() {
  const [params, setParams] = useSearchParams();
  const { data: me } = useMe();
  const { data: projects = [] } = useProjects();
  const { map: peopleMap = {} } = usePeople();
  const { active: activeFormula, data: allFormulas = [] } = useActiveQcFormula();
  const { data: drawings = [] } = useQcDrawings();
  const { data: pdfs = [] } = useQcPdfs();
  const { data: revisions = [], isLoading } = useQcRevisions();
  const { data: reviews = [], isLoading: reviewsLoading } = useQcPdfReviews();
  const { savePdfReview } = useQcMutations();

  const canReview = ["qc", "admin"].includes(me?.role);
  const canSeeGrade = !["employee", "team_lead", "client"].includes(me?.role);   // engineers see QC's comments, not PDF grades
  const projectId = params.get("project") || "";
  const folderId = params.get("folder") || "";
  const selectedRevisionId = params.get("revision") || "";
  const go = (next) => setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)));   // project / folder / revision in the URL

  const selectedRevision = useMemo(() => revisions.find((r) => r.id === selectedRevisionId) || null, [revisions, selectedRevisionId]);
  const selectedPdf = useMemo(() => pdfs.find((p) => p.id === selectedRevision?.pdf_id) || null, [pdfs, selectedRevision]);
  const selectedDrawing = useMemo(() => drawings.find((d) => d.id === selectedRevision?.drawing_id) || null, [drawings, selectedRevision]);
  const selectedProject = useMemo(() => projects.find((p) => p.id === selectedRevision?.project_id) || null, [projects, selectedRevision]);
  const existingReview = useMemo(() => reviews.find((r) => r.revision_id === selectedRevisionId) || null, [reviews, selectedRevisionId]);
  const decisionLocked = ["submitted", "rework_requested", "approved"].includes(existingReview?.status);
  const canEditReview = canReview && !decisionLocked && !reviewsLoading;
  const finalDecisionText = existingReview?.status === "approved"
    ? `QC approved ${selectedRevision?.revision_code}. Its grade and error counts are locked.`
    : existingReview?.status === "rework_requested"
      ? `Rework was requested for ${selectedRevision?.revision_code}. Its review is locked; assess the corrected upload as a new revision.`
      : `QC submitted the review for ${selectedRevision?.revision_code}. Its grade and error counts are locked.`;

  const reviewFormula = useMemo(() => {
    if (existingReview?.formula_version_id) {
      return allFormulas.find((f) => f.id === existingReview.formula_version_id) || activeFormula;
    }
    return activeFormula;
  }, [existingReview, allFormulas, activeFormula]);

  const [pageCount, setPageCount] = useState("1");
  const [counts, setCounts] = useState(emptyCounts);
  const [remarks, setRemarks] = useState("");
  const [markedFile, setMarkedFile] = useState(null);
  const [pendingMarkedUrl, setPendingMarkedUrl] = useState("");
  const [previewSource, setPreviewSource] = useState("revision");
  const [zoom, setZoom] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!selectedRevision) return;
    setPageCount(String(existingReview?.page_count ?? selectedRevision.page_count ?? 1));
    if (existingReview) {
      const next = {};
      ERROR_CATEGORIES.forEach((c) => { next[c.key] = String(existingReview[c.key] ?? 0); });
      setCounts(next);
      setRemarks(existingReview.remarks || "");
    } else {
      setCounts(emptyCounts());
      setRemarks("");
    }
    setMarkedFile(null);
    setPreviewSource("revision");
  }, [selectedRevisionId, existingReview?.id]);

  useEffect(() => {
    if (!markedFile) {
      // Clear the previous browser-managed preview when the selection is removed.
      // oxlint-disable-next-line react/set-state-in-effect
      setPendingMarkedUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(markedFile);
    // Keep the browser-managed preview URL in state and revoke it when this file changes.
    // oxlint-disable-next-line react/set-state-in-effect
    setPendingMarkedUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [markedFile]);

  const calc = useMemo(() => calculatePdfMetrics({ pageCount, counts, formula: reviewFormula }), [pageCount, counts, reviewFormula]);

  const pdfUrl = useSignedFileUrl("qc-pdfs", selectedRevision?.storage_path);
  const markedUpUrl = useSignedFileUrl("qc-pdfs", selectedRevision?.marked_up_storage_path);
  const markupPreviewUrl = pendingMarkedUrl || markedUpUrl;
  const activePreviewUrl = previewSource === "markup" && markupPreviewUrl ? markupPreviewUrl : pdfUrl;
  const activePreviewTitle = previewSource === "markup" && markupPreviewUrl ? "QC marked-up PDF" : `${selectedRevision?.revision_code || "Revision"} original PDF`;

  const basicList = ERROR_CATEGORIES.filter((c) => (reviewFormula?.basic_categories || []).includes(c.key));
  const criticalList = ERROR_CATEGORIES.filter((c) => !(reviewFormula?.basic_categories || []).includes(c.key));

  const stepCount = (key, delta) => {
    setCounts((prev) => {
      const cur = Math.max(0, Number(prev[key] || 0) + delta);
      return { ...prev, [key]: String(cur) };
    });
  };

  const pdfRevisions = useMemo(() => (selectedRevision ? revisions.filter((r) => r.pdf_id === selectedRevision.pdf_id) : []), [revisions, selectedRevision]);
  const reviewByRev = useMemo(() => new Map(reviews.map((r) => [r.revision_id, r])), [reviews]);
  const folderName = selectedDrawing?.name || "Folder";

  const prevComparison = useMemo(() => {
    if (!canSeeGrade || !selectedRevision?.previous_revision_id) return null;
    const prevReview = reviews.find((r) => r.revision_id === selectedRevision.previous_revision_id);
    if (!prevReview || !calc.valid) return null;
    return compareRevisions(prevReview, {
      ...calc.counts,
      basic_errors: calc.basicErrors,
      critical_errors: calc.criticalErrors,
      error_density: calc.errorDensity,
      quality_grade: calc.qualityGrade,
    });
  }, [selectedRevision, reviews, calc]);

  const handleSave = async (status) => {
    if (!selectedRevision || !calc.valid) {
      toast.error(calc.error || "Please fix invalid inputs before saving.");
      return;
    }
    try {
      let markedPath = null;
      if (markedFile) {
        const clean = markedFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        markedPath = `${selectedRevision.project_id}/${selectedRevision.drawing_id}/marked_${Date.now()}_${clean}`;
        await uploadWithProgress("qc-pdfs", markedPath, markedFile);
      }
      await savePdfReview.mutateAsync({
        revision_id: selectedRevision.id,
        page_count: calc.pageCount,
        ...calc.counts,
        status,
        remarks: remarks.trim() || null,
        marked_up_path: markedPath,
      });
      toast.success(
        status === "draft" ? "Draft saved."
          : status === "rework_requested" ? "Sent for rework — CAD engineer notified."
            : status === "approved" ? "PDF approved — CAD engineer notified."
              : "Review submitted."
      );
      setMarkedFile(null);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const renderCounterRow = (cat) => (
    <div key={cat.key} className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0D172A] px-3 py-2">
      <span className="text-sm text-slate-200">{cat.label}</span>
      <div className="flex items-center gap-1">
        {canEditReview && (
          <button type="button" onClick={() => stepCount(cat.key, -1)} className="grid h-7 w-7 place-items-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800">
            <Minus size={13} />
          </button>
        )}
        <input
          type="text"
          inputMode="numeric"
          disabled={!canEditReview}
          className="w-14 rounded-lg border border-slate-700 bg-[#111C32] py-1 text-center font-mono text-sm font-semibold text-white outline-none focus:border-blue-500"
          value={counts[cat.key]}
          onChange={(e) => setCounts((prev) => ({ ...prev, [cat.key]: e.target.value }))}
        />
        {canEditReview && (
          <button type="button" onClick={() => stepCount(cat.key, 1)} className="grid h-7 w-7 place-items-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800">
            <Plus size={13} />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <Page
      eyebrow="Quality Control"
      title="PDF QC Review"
      subtitle={selectedRevision ? "1. Inspect the PDF (here or in Bluebeam) · 2. Enter error counts · 3. Submit, approve or send for rework." : "Pick a project, then a folder, then the PDF to review."}
      actions={selectedRevision && (
        <button onClick={() => go({ project: selectedRevision.project_id, folder: selectedRevision.drawing_id })} className={btnGhost}>
          <FolderTree size={15} /> Browse PDFs
        </button>
      )}
    >
      {isLoading ? <Loading /> : !selectedRevision ? (
        <PdfPicker projects={projects} drawings={drawings} pdfs={pdfs} revisions={revisions} peopleMap={peopleMap}
          projectId={projectId} folderId={folderId}
          onProject={(id) => go({ project: id })} onFolder={(id) => go({ project: projectId, folder: id })}
          onOpen={(rid) => go({ revision: rid })} />
      ) : (
        <div className="space-y-6">
          {/* Clean Summary Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#111C32] px-5 py-4">
            <div>
              <p className="flex flex-wrap items-center gap-1 text-xs text-slate-400">
                <button onClick={() => go({})} className="hover:text-blue-300">Projects</button> ›
                <button onClick={() => go({ project: selectedRevision.project_id })} className="hover:text-blue-300">{selectedProject?.name}</button> ›
                <button onClick={() => go({ project: selectedRevision.project_id, folder: selectedRevision.drawing_id })} className="hover:text-blue-300">{folderName}</button>
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-white">
                {selectedPdf?.file_name} <span className="ml-2 rounded-md bg-blue-500/20 px-2 py-0.5 text-xs text-blue-300">{selectedRevision.revision_code}</span>
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                CAD Engineer: <strong className="text-slate-200">{personName(peopleMap, selectedRevision.assigned_engineer_id || selectedPdf?.assigned_engineer_id)}</strong>
              </p>
            </div>
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${REVISION_STATUS_STYLE[selectedRevision.review_status] || ""}`}>
              {REVISION_STATUS_LABEL[selectedRevision.review_status] || selectedRevision.review_status}
            </span>
          </div>

          <div className={`grid grid-cols-1 gap-6 ${fullscreen ? "" : "xl:grid-cols-12"}`}>
            {/* Left: PDF Viewer */}
            <div className={fullscreen ? "col-span-1" : "xl:col-span-7"}>
              <Card
                title="PDF Preview"
                actions={
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => setZoom((z) => Math.max(50, z - 15))} className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"><ZoomOut size={15} /></button>
                    <span className="px-1.5 text-xs text-slate-300">{zoom}%</span>
                    <button onClick={() => setZoom((z) => Math.min(200, z + 15))} className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"><ZoomIn size={15} /></button>
                    <button onClick={() => setFullscreen((f) => !f)} className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"><Maximize2 size={15} /></button>
                    {activePreviewUrl && (
                      <a href={activePreviewUrl} target="_blank" rel="noreferrer" download className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-blue-300 hover:bg-slate-700">
                        <Download size={14} /> Open PDF
                      </a>
                    )}
                  </div>
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0D172A] px-4 py-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">Choose a PDF to inspect</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">The original upload stays unchanged; QC annotations are a separate file.</p>
                  </div>
                  <div className="flex flex-wrap gap-2" role="tablist" aria-label="PDF to preview">
                    <button type="button" role="tab" aria-selected={previewSource === "revision"} onClick={() => setPreviewSource("revision")} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${previewSource === "revision" ? "border-blue-500/50 bg-blue-500/15 text-blue-200" : "border-slate-700 text-slate-400 hover:text-white"}`}>
                      Original · {selectedRevision.revision_code}
                    </button>
                    <button type="button" role="tab" aria-selected={previewSource === "markup"} disabled={!markupPreviewUrl} onClick={() => setPreviewSource("markup")} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${previewSource === "markup" ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200" : "border-slate-700 text-slate-400 enabled:hover:text-white"}`}>
                      QC marked-up copy{pendingMarkedUrl ? " · selected" : markedUpUrl ? "" : " · none attached"}
                    </button>
                  </div>
                </div>
                {markedFile && <p className="border-b border-emerald-500/20 bg-emerald-500/5 px-4 py-2 text-xs text-emerald-200">Ready to attach for the engineer: <strong>{markedFile.name}</strong>. It will be stored alongside the original revision.</p>}
                <div className="h-[600px] overflow-auto bg-[#090F1E] p-3">
                  {activePreviewUrl ? (
                    <iframe title={activePreviewTitle} src={`${activePreviewUrl}#toolbar=1&navpanes=1`} className="h-full rounded-lg border border-slate-800 bg-white" style={{ width: `${zoom}%`, minWidth: "100%" }} />
                  ) : (
                    <Empty icon={FileText} title="No PDF attached to this revision" text="You can still enter page count and error totals on the right." />
                  )}
                </div>
              </Card>
            </div>

            {/* Right: Simple Grouped Error Entry + Big Clear Grade Card */}
            <div className={fullscreen ? "col-span-1" : "xl:col-span-5"}>
              <Card title="Enter Error Counts" subtitle="Grade updates automatically as you type.">
                <div className="space-y-4 p-5">
                  {/* Live Grade Result Banner */}
                  {calc.valid ? (
                    <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-700 bg-[#0D172A] p-4">
                      <div>
                        <p className="text-xs text-slate-400">{canSeeGrade ? "Auto-Calculated Result" : "QC findings"}</p>
                        <p className="mt-1 text-sm text-slate-200">
                          Basic: <strong className="text-sky-300">{calc.basicErrors}</strong> · Critical: <strong className="text-orange-300">{calc.criticalErrors}</strong>
                        </p>
                        {canSeeGrade && (
                          <p className="mt-0.5 text-xs text-slate-400">
                            Error Density: <strong className="font-mono text-white">{calc.errorDensity.toFixed(reviewFormula?.decimal_precision ?? 2)}</strong> ({QC_GRADE_MEANING[calc.qualityGrade]})
                          </p>
                        )}
                      </div>
                      {canSeeGrade && (
                        <span className={`rounded-2xl border px-4 py-2 text-2xl font-extrabold ${QC_GRADE_STYLE[calc.qualityGrade]}`}>
                          {calc.qualityGrade}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">{calc.error}</div>
                  )}

                  {decisionLocked && <div role="status" className={`rounded-xl border p-3 text-sm ${existingReview.status === "rework_requested" ? "border-amber-500/25 bg-amber-500/10 text-amber-100" : "border-emerald-500/25 bg-emerald-500/10 text-emerald-100"}`}><strong>Review locked.</strong> {finalDecisionText}</div>}

                  <Field label="Total PDF Pages">
                    <input type="number" min="1" step="1" disabled={!canEditReview} className={inputCls} value={pageCount} onChange={(e) => setPageCount(e.target.value)} />
                  </Field>

                  {/* Group 1: Basic Errors */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-sky-400">Basic Errors (Weight ×{reviewFormula?.basic_weight ?? 1})</p>
                    {basicList.map(renderCounterRow)}
                  </div>

                  {/* Group 2: Critical Errors */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-orange-400">Critical Errors (Weight ×{reviewFormula?.critical_weight ?? 3})</p>
                    {criticalList.map(renderCounterRow)}
                  </div>

                  {prevComparison && (
                    <div className="rounded-xl border border-slate-800 bg-[#0D172A] px-3.5 py-2.5 text-xs text-slate-300">
                      <span className="font-semibold">vs Previous Rev: </span>
                      <span className={prevComparison.status === "Improved" ? "font-bold text-emerald-400" : prevComparison.status === "Deteriorated" ? "font-bold text-red-400" : "text-slate-400"}>
                        {prevComparison.status === "Improved" && <ArrowDownRight size={13} className="mr-0.5 inline" />}
                        {prevComparison.status === "Deteriorated" && <ArrowUpRight size={13} className="mr-0.5 inline" />}
                        {prevComparison.status}
                      </span>{" "}
                      ({prevComparison.prevGrade} → {prevComparison.currGrade})
                    </div>
                  )}

                  <Field label="Remarks / Rework Notes">
                    <textarea className={inputCls} rows={2} disabled={!canEditReview} placeholder="Optional notes for the CAD engineer..." value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                  </Field>

                  {canEditReview && (
                    <>
                      <div className="rounded-xl border border-slate-700 bg-[#0D172A] p-3">
                        <div className="flex items-start gap-2">
                          <Upload size={15} className="mt-0.5 shrink-0 text-emerald-400" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-100">QC annotated PDF for the engineer <span className="font-normal text-slate-500">(optional)</span></p>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">Attach a separate marked-up copy to help explain rework. The original revision PDF remains available unchanged.</p>
                            {markedFile && <p className="mt-2 truncate text-xs text-emerald-200">Selected: {markedFile.name}</p>}
                            <div className="mt-2 flex flex-wrap gap-2">
                              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-600 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/50 hover:text-white">
                                <Upload size={13} /> {markedFile ? "Choose another PDF" : "Choose marked-up PDF"}
                                <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f && (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"))) { setMarkedFile(f); setPreviewSource("markup"); } else if (f) toast.error("Please choose a PDF file."); e.target.value = ""; }} />
                              </label>
                              {markedFile && <button type="button" onClick={() => setMarkedFile(null)} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white">Clear new selection</button>}
                              {markedUpUrl && <button type="button" onClick={() => setPreviewSource("markup")} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/10">View saved copy</button>}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button onClick={() => handleSave("draft")} disabled={savePdfReview.isPending || !calc.valid} className={btnGhost}><Save size={15} /> Save Draft</button>
                        <button onClick={() => handleSave("submitted")} disabled={savePdfReview.isPending || !calc.valid} className={btnPrimary}><Send size={15} /> Submit</button>
                        <button onClick={() => handleSave("rework_requested")} disabled={savePdfReview.isPending || !calc.valid} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2.5 text-sm font-semibold text-red-300 hover:bg-red-500/25 disabled:opacity-50"><RotateCcw size={15} /> Send Rework</button>
                        <button onClick={() => handleSave("approved")} disabled={savePdfReview.isPending || !calc.valid} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><CheckCircle2 size={15} /> Approve</button>
                      </div>
                    </>
                  )}
                </div>
              </Card>
            </div>
          </div>

          {/* Rework / version history of THIS PDF only */}
          <Card title={`Rework & version history — ${selectedPdf?.file_name || "PDF"}`} subtitle="Every upload of this PDF, newest first, with QC's comments. Click a revision to open it.">
            <div className="p-5">
              <RevisionTimeline revisions={pdfRevisions} reviewByRev={reviewByRev} peopleMap={peopleMap} selectedId={selectedRevisionId} onSelect={(r) => go({ revision: r.id })} showGrade={canSeeGrade} />
            </div>
          </Card>
        </div>
      )}
    </Page>
  );
}
