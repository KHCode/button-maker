export const FONT_OPTIONS = [
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Georgia", value: "Georgia, 'Times New Roman', serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Courier New", value: "'Courier New', Courier, monospace" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Impact", value: "Impact, 'Arial Narrow Bold', sans-serif" },
  { label: "Comic Sans", value: "'Comic Neue', 'Comic Sans MS', sans-serif" },
  { label: "Brush Script", value: "'Dancing Script', 'Brush Script MT', cursive" },
];

export const DEFAULT_DIAMETER = 2.625; // full artwork/cut circle, inches (2 5/8")
export const FINISHED_DIAMETER = 2.25; // finished/visible button face after assembly (2 1/4")
export const SAFE_INSET = (DEFAULT_DIAMETER - FINISHED_DIAMETER) / 2; // dashed guide inset, inches
export const SNAP_THRESHOLD = 0.05; // inches
export const MAX_HISTORY = 50;

export const PAGE_W = 8.5; // Letter
export const PAGE_H = 11;
export const PAGE_MARGIN = 0.5;
export const GUTTER = 0.25;
