import { PAGE_W, PAGE_H, PAGE_MARGIN, GUTTER } from "../constants";

// Works out how many button copies fit on a Letter page, and where the
// dashed cut-guide lines between them should sit.
export function computePrintLayout(diameter) {
  const usableW = PAGE_W - 2 * PAGE_MARGIN;
  const usableH = PAGE_H - 2 * PAGE_MARGIN;
  const cols = Math.max(1, Math.floor((usableW + GUTTER) / (diameter + GUTTER)));
  const rows = Math.max(1, Math.floor((usableH + GUTTER) / (diameter + GUTTER)));
  const totalCopies = cols * rows;
  const gridW = cols * diameter + (cols - 1) * GUTTER;
  const gridH = rows * diameter + (rows - 1) * GUTTER;
  const marginLeft = (PAGE_W - gridW) / 2;
  const marginTop = (PAGE_H - gridH) / 2;

  // Dashed cut-guide lines centered in the gutter between adjacent copies,
  // spanning the full sheet so they're easy to follow with scissors/a blade.
  const vGuideLines = Array.from({ length: Math.max(0, cols - 1) }, (_, c) =>
    marginLeft + c * (diameter + GUTTER) + diameter + GUTTER / 2
  );
  const hGuideLines = Array.from({ length: Math.max(0, rows - 1) }, (_, r) =>
    marginTop + r * (diameter + GUTTER) + diameter + GUTTER / 2
  );

  return { cols, rows, totalCopies, gridW, gridH, marginLeft, marginTop, vGuideLines, hGuideLines };
}
