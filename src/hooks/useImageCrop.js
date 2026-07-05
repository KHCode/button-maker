import { useRef, useState } from "react";
import { clamp } from "../utils";

// Drives the crop dialog: dragging/resizing a crop rect over a scaled-down
// preview of the image, then rasterizing the selected region at full
// resolution when applied.
export function useImageCrop({ layers, commit }) {
  const [cropState, setCropState] = useState(null);
  const cropDragRef = useRef(null);

  const openCrop = (layer) => {
    const src = layer.originalSrc || layer.src;
    const img = new Image();
    img.onload = () => {
      const previewW = 300;
      const previewH = Math.round(previewW * (img.height / img.width));
      const cropFrac = layer.crop || { x: 0, y: 0, w: 1, h: 1 };
      setCropState({
        layerId: layer.id,
        previewW,
        previewH,
        naturalW: img.width,
        naturalH: img.height,
        rect: {
          x: cropFrac.x * previewW,
          y: cropFrac.y * previewH,
          w: cropFrac.w * previewW,
          h: cropFrac.h * previewH,
        },
      });
    };
    img.src = src;
  };

  const onCropPointerMove = (e) => {
    const cd = cropDragRef.current;
    if (!cd) return;
    setCropState((cs) => {
      if (!cs) return cs;
      const dx = e.clientX - cd.startX;
      const dy = e.clientY - cd.startY;
      if (cd.mode === "move") {
        const x = clamp(cd.origX + dx, 0, cs.previewW - cs.rect.w);
        const y = clamp(cd.origY + dy, 0, cs.previewH - cs.rect.h);
        return { ...cs, rect: { ...cs.rect, x, y } };
      }
      const w = clamp(cd.origW + dx, 20, cs.previewW - cs.rect.x);
      const h = clamp(cd.origH + dy, 20, cs.previewH - cs.rect.y);
      return { ...cs, rect: { ...cs.rect, w, h } };
    });
  };

  const onCropPointerUp = () => {
    cropDragRef.current = null;
    window.removeEventListener("pointermove", onCropPointerMove);
    window.removeEventListener("pointerup", onCropPointerUp);
  };

  const onCropRectPointerDown = (e) => {
    e.stopPropagation();
    cropDragRef.current = {
      mode: "move",
      startX: e.clientX,
      startY: e.clientY,
      origX: cropState.rect.x,
      origY: cropState.rect.y,
    };
    window.addEventListener("pointermove", onCropPointerMove);
    window.addEventListener("pointerup", onCropPointerUp);
  };

  const onCropHandlePointerDown = (e) => {
    e.stopPropagation();
    cropDragRef.current = {
      mode: "resize",
      startX: e.clientX,
      startY: e.clientY,
      origW: cropState.rect.w,
      origH: cropState.rect.h,
    };
    window.addEventListener("pointermove", onCropPointerMove);
    window.addEventListener("pointerup", onCropPointerUp);
  };

  const resetCropRect = () => {
    setCropState((cs) => (cs ? { ...cs, rect: { x: 0, y: 0, w: cs.previewW, h: cs.previewH } } : cs));
  };

  const applyCrop = () => {
    if (!cropState) return;
    const layer = layers.find((l) => l.id === cropState.layerId);
    if (!layer) return setCropState(null);
    const src = layer.originalSrc || layer.src;
    const img = new Image();
    img.onload = () => {
      const scaleX = cropState.naturalW / cropState.previewW;
      const scaleY = cropState.naturalH / cropState.previewH;
      const sx = cropState.rect.x * scaleX;
      const sy = cropState.rect.y * scaleY;
      const sw = cropState.rect.w * scaleX;
      const sh = cropState.rect.h * scaleY;
      const canvasEl = document.createElement("canvas");
      canvasEl.width = Math.max(1, Math.round(sw));
      canvasEl.height = Math.max(1, Math.round(sh));
      const ctx = canvasEl.getContext("2d");
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvasEl.width, canvasEl.height);
      const dataUrl = canvasEl.toDataURL("image/png");
      const newAspect = canvasEl.width / canvasEl.height;
      commit((ls) =>
        ls.map((l) =>
          l.id === layer.id
            ? {
                ...l,
                src: dataUrl,
                originalSrc: l.originalSrc || l.src,
                naturalAspect: newAspect,
                crop: {
                  x: cropState.rect.x / cropState.previewW,
                  y: cropState.rect.y / cropState.previewH,
                  w: cropState.rect.w / cropState.previewW,
                  h: cropState.rect.h / cropState.previewH,
                },
                height: l.lockAspect ? +(l.width / newAspect).toFixed(2) : l.height,
              }
            : l
        )
      );
      setCropState(null);
    };
    img.src = src;
  };

  return {
    cropState,
    openCrop,
    closeCrop: () => setCropState(null),
    onCropRectPointerDown,
    onCropHandlePointerDown,
    resetCropRect,
    applyCrop,
  };
}
