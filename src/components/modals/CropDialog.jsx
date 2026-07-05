import { RotateCcw } from "lucide-react";

export default function CropDialog({
  cropState,
  layer,
  onRectPointerDown,
  onHandlePointerDown,
  onReset,
  onCancel,
  onApply,
}) {
  if (!cropState || !layer) return null;
  return (
    <div className="bm-modal-backdrop no-print" onPointerDown={onCancel}>
      <div className="bm-modal" style={{ width: cropState.previewW + 44 }} onPointerDown={(e) => e.stopPropagation()}>
        <h2>Crop image</h2>
        <div
          style={{
            position: "relative",
            width: cropState.previewW,
            height: cropState.previewH,
            margin: "0 auto",
            background: "#111",
            overflow: "hidden",
            borderRadius: 6,
          }}
        >
          <img
            src={layer.originalSrc || layer.src}
            alt=""
            draggable={false}
            style={{ width: cropState.previewW, height: cropState.previewH, display: "block", opacity: 0.35 }}
          />
          <div
            onPointerDown={onRectPointerDown}
            style={{
              position: "absolute",
              left: cropState.rect.x,
              top: cropState.rect.y,
              width: cropState.rect.w,
              height: cropState.rect.h,
              border: "2px solid #3d63dd",
              cursor: "move",
              backgroundImage: `url(${layer.originalSrc || layer.src})`,
              backgroundSize: `${cropState.previewW}px ${cropState.previewH}px`,
              backgroundPosition: `-${cropState.rect.x}px -${cropState.rect.y}px`,
            }}
          >
            <div
              onPointerDown={onHandlePointerDown}
              className="resize-handle"
              style={{ right: -6, bottom: -6, cursor: "nwse-resize" }}
            />
          </div>
        </div>
        <div className="bm-modal-actions" style={{ justifyContent: "space-between" }}>
          <button className="bm-btn" onClick={onReset}>
            <RotateCcw size={14} /> Reset
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="bm-btn" onClick={onCancel}>Cancel</button>
            <button className="bm-btn primary" onClick={onApply}>Apply crop</button>
          </div>
        </div>
      </div>
    </div>
  );
}
