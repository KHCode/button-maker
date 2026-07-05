// Shared box/measurement math for layers, used by both the drag/snap logic
// and the distribute-evenly tool.
export function getLayerBox(layer) {
  if (layer.type === "image") return { w: layer.width, h: layer.height };
  const lines = Math.max(1, (layer.content || "").split("\n").length);
  const lineH = (layer.fontSizePt / 72) * (layer.lineHeight || 1.2);
  return { w: layer.width, h: lineH * lines };
}
