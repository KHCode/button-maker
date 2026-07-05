import { GUTTER, PAGE_W, PAGE_H } from "../constants";

// ---------- PDF export ----------
// Text is captured from the live, actually-rendered editor DOM (so the
// real font is used, exactly as shown on screen) via html2canvas — but
// rather than trusting html2canvas's own idea of *where* the text sits
// within that capture (the part that's been buggy), we scan the resulting
// pixels ourselves to find the true ink bounding box, crop tightly to it,
// and place that trimmed image using coordinates we compute directly from
// the layer's own position/alignment. That keeps html2canvas responsible
// only for "draw these glyphs in this font" and nothing about positioning.

const loadScript = (src) =>
  new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(s);
  });

export const ensurePdfLibs = async () => {
  if (!window.html2canvas) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js");
  }
  if (!(window.jspdf && window.jspdf.jsPDF)) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
  }
};

// Font fallback used only if a text layer's live node can't be captured
// for some reason (jsPDF's built-in fonts are just Helvetica/Times/Courier,
// so this is an approximation of last resort, not the normal path).
const PDF_FONT_MAP = {
  "Arial, Helvetica, sans-serif": "helvetica",
  "Georgia, 'Times New Roman', serif": "times",
  "'Times New Roman', Times, serif": "times",
  "'Courier New', Courier, monospace": "courier",
  "Verdana, Geneva, sans-serif": "helvetica",
  "Impact, 'Arial Narrow Bold', sans-serif": "helvetica",
  "'Comic Neue', 'Comic Sans MS', sans-serif": "helvetica",
  "'Dancing Script', 'Brush Script MT', cursive": "times",
};

const hexToRgb = (hex) => {
  const clean = (hex || "#111111").replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = parseInt(full, 16) || 0;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

const drawTextLayerFallback = (pdf, layer, originX, originY) => {
  const family = PDF_FONT_MAP[layer.fontFamily] || "helvetica";
  const bold = layer.fontWeight === 700;
  const italic = layer.fontStyle === "italic";
  const style = bold && italic ? "bolditalic" : bold ? "bold" : italic ? "italic" : "normal";
  pdf.setFont(family, style);
  pdf.setFontSize(layer.fontSizePt);
  const { r, g, b } = hexToRgb(layer.color);
  pdf.setTextColor(r, g, b);
  const lines = pdf.splitTextToSize(layer.content || "", layer.width);
  const lineHeightIn = (layer.fontSizePt / 72) * (layer.lineHeight || 1.2);
  const boxLeft = originX + layer.x;
  const boxTop = originY + layer.y;
  let x = boxLeft;
  if (layer.align === "center") x = boxLeft + layer.width / 2;
  else if (layer.align === "right") x = boxLeft + layer.width;
  lines.forEach((line, i) => {
    pdf.text(line, x, boxTop + i * lineHeightIn, { align: layer.align, baseline: "top" });
  });
};

const drawImageLayer = (pdf, layer, originX, originY) => {
  const match = /^data:image\/(\w+);/.exec(layer.src || "");
  let fmt = (match && match[1] ? match[1] : "png").toUpperCase();
  if (fmt === "JPG") fmt = "JPEG";
  try {
    pdf.addImage(layer.src, fmt, originX + layer.x, originY + layer.y, layer.width, layer.height);
  } catch (err) {
    pdf.addImage(layer.src, "PNG", originX + layer.x, originY + layer.y, layer.width, layer.height);
  }
};

const TEXT_CAPTURE_SCALE = 6; // high-res so raster text stays crisp when printed
const CAPTURE_PPI = 96 * TEXT_CAPTURE_SCALE;

// Rasterize one text layer's live DOM node with its real font, then find
// the tight bounding box of actual ink (non-transparent pixels) so we can
// discard whatever padding/leading html2canvas added around it.
async function captureTextInk(node, layer) {
  if (!node || !(layer.content || "").trim()) return null;
  // Passing custom width/height/windowWidth/windowHeight to html2canvas
  // (tried previously to fix a truncation bug) turned out to sometimes
  // shift the actually-rendered content outside the specified capture
  // region entirely. Safer fix: temporarily make the real DOM box tall
  // enough for the fully-wrapped text (including descenders) via a normal
  // style change, then let html2canvas use its ordinary default capture
  // behavior on that correctly-sized box — no special options needed.
  const prevHeight = node.style.height;
  const prevOverflow = node.style.overflow;
  try {
    const liveH = node.offsetHeight;
    node.style.height = `${Math.ceil(liveH * 1.6) + 60}px`;
    node.style.overflow = "visible";
    await new Promise((res) => requestAnimationFrame(res));

    const canvas = await window.html2canvas(node, {
      backgroundColor: null,
      scale: TEXT_CAPTURE_SCALE,
      useCORS: true,
    });
    const { width, height } = canvas;
    if (!width || !height) return null;
    const ctx = canvas.getContext("2d");
    const data = ctx.getImageData(0, 0, width, height).data;
    // A low threshold matters here: thin, anti-aliased edges — like the
    // tip of a descender tail on a 'y' or 'g' — can have very low alpha,
    // and a stricter threshold was clipping them as "not real ink".
    const ALPHA_THRESHOLD = 1;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      const rowStart = y * width * 4;
      for (let x = 0; x < width; x++) {
        if (data[rowStart + x * 4 + 3] > ALPHA_THRESHOLD) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    // A couple of extra pixels of padding on every side, clamped to the
    // canvas bounds, as further insurance against clipping faint edges.
    const PAD = 3;
    const cropX = Math.max(0, minX - PAD);
    const cropY = Math.max(0, minY - PAD);
    const cropX2 = Math.min(width - 1, maxX + PAD);
    const cropY2 = Math.min(height - 1, maxY + PAD);
    const inkW = cropX2 - cropX + 1;
    const inkH = cropY2 - cropY + 1;
    const cropCanvas = document.createElement("canvas");
    cropCanvas.width = inkW;
    cropCanvas.height = inkH;
    cropCanvas.getContext("2d").drawImage(canvas, cropX, cropY, inkW, inkH, 0, 0, inkW, inkH);
    return {
      dataUrl: cropCanvas.toDataURL("image/png"),
      inkWIn: inkW / CAPTURE_PPI,
      inkHIn: inkH / CAPTURE_PPI,
      // Horizontal offset within the original capture — the box's own
      // top-left corner is exactly (layer.x, layer.y), so this tells us
      // exactly how far the ink sits from that corner. This has proven
      // reliable for horizontal placement (preserves alignment + any
      // small left-bearing).
      offsetXIn: cropX / CAPTURE_PPI,
      // For vertical placement we deliberately do NOT use the equivalent
      // raw crop offset — once the box's CSS height is artificially
      // increased (see below, to avoid truncating descenders), that
      // offset stopped reliably matching the on-screen leading and
      // overcorrected the position. Instead we rely on the CSS spec
      // guarantee that a line box's leading is split evenly above and
      // below its content, which means the ink block should sit
      // essentially centered within the *natural* (un-enlarged) box
      // height — matching what the live editor actually shows.
      naturalHeightIn: liveH / 96,
    };
  } catch (err) {
    return null;
  } finally {
    node.style.height = prevHeight;
    node.style.overflow = prevOverflow;
  }
}

const placeTextInk = (pdf, layer, ink, originX, originY) => {
  const placeX = originX + layer.x + ink.offsetXIn;
  const placeY = originY + layer.y + (ink.naturalHeightIn - ink.inkHIn) / 2;
  pdf.addImage(ink.dataUrl, "PNG", placeX, placeY, ink.inkWIn, ink.inkHIn);
};

// Builds the full print-sheet PDF (all copies + cut guides) and returns it
// as a blob. `layerNodes` maps layer id -> live DOM node, so text layers can
// be captured with their real on-screen font.
export async function buildPrintPdf({ layers, layerNodes, diameter, printLayout }) {
  const { cols, totalCopies, marginLeft, marginTop, vGuideLines, hGuideLines } = printLayout;

  const textInkById = {};
  for (const layer of layers) {
    if (layer.type === "text") {
      textInkById[layer.id] = await captureTextInk(layerNodes[layer.id], layer);
    }
  }

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: "in", format: "letter", orientation: "portrait" });
  const sortedLayers = [...layers].sort((a, b) => a.zIndex - b.zIndex);

  for (let i = 0; i < totalCopies; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const originX = marginLeft + c * (diameter + GUTTER);
    const originY = marginTop + r * (diameter + GUTTER);

    pdf.setDrawColor(187, 187, 187);
    pdf.setLineWidth(0.5 / 72);
    pdf.circle(originX + diameter / 2, originY + diameter / 2, diameter / 2, "S");

    sortedLayers.forEach((layer) => {
      if (layer.type === "image") {
        drawImageLayer(pdf, layer, originX, originY);
        return;
      }
      const ink = textInkById[layer.id];
      if (ink) placeTextInk(pdf, layer, ink, originX, originY);
      else drawTextLayerFallback(pdf, layer, originX, originY);
    });
  }

  pdf.setDrawColor(170, 170, 170);
  pdf.setLineWidth(0.75 / 72);
  if (pdf.setLineDashPattern) pdf.setLineDashPattern([3 / 72, 2 / 72], 0);
  vGuideLines.forEach((x) => pdf.line(x, 0, x, PAGE_H));
  hGuideLines.forEach((y) => pdf.line(0, y, PAGE_W, y));
  if (pdf.setLineDashPattern) pdf.setLineDashPattern([], 0);

  return { blob: pdf.output("blob"), filename: "button-print-sheet.pdf" };
}
