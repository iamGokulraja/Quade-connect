// Browser-side helpers for drawing PDFs (no libraries needed).

// Page count from the PDF itself: the biggest "/Type /Pages ... /Count N" wins, else count "/Type /Page" objects.
export async function detectPdfPageCount(file) {
  try {
    const text = new TextDecoder("latin1").decode(await file.arrayBuffer());
    let best = 0;
    for (const m of text.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)) {
      best = Math.max(best, Number(m[1] || m[2] || 0));
    }
    if (best > 0) return best;
    const single = text.match(/\/Type\s*\/Page\b(?!s)/g);
    if (single?.length) return single.length;
  } catch { /* fall through */ }
  return 1;
}

// Rev-A1, Rev-A2, ... from the revisions that already exist
export function nextRevisionCode(revisions = []) {
  const max = revisions.reduce((m, r) => Math.max(m, Number(r.revision_number) || 0), 0);
  return `Rev-A${max + 1}`;
}

export const PDF_MAX_MB = 50;
export const isPdf = (f) => !!f && (f.type === "application/pdf" || /\.pdf$/i.test(f.name || ""));
export const cleanName = (n) => String(n || "drawing.pdf").replace(/[^a-zA-Z0-9._-]/g, "_");

// Self-check shown before every submission: four quick ticks to cut avoidable QC errors.
export const PREFLIGHT_ITEMS = [
  { id: "base", text: "I used the latest base drawings and RFI updates" },
  { id: "dims", text: "Dimensions, scales and title block are correct" },
  { id: "prev", text: "Earlier QC comments are fully fixed (if this is a revision)" },
  { id: "pages", text: "The PDF exports cleanly with every page present" },
];
