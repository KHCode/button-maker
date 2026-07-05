import { ZoomIn, ZoomOut } from "lucide-react";
import { SAFE_INSET } from "../constants";
import { clamp } from "../utils";
import Layer from "./Layer";

export default function Canvas({
  canvasRef,
  registerLayerRef,
  diameter,
  zoom,
  setZoom,
  layers,
  selectedIds,
  editingTextId,
  snapGuides,
  onDeselectAll,
  onLayerPointerDown,
  onResizePointerDown,
  onStartEditText,
  onTextChange,
  onTextBlur,
}) {
  const sortedLayers = [...layers].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div className="bm-stage" onPointerDown={onDeselectAll}>
      <div className="bm-canvas-outer">
        <div
          ref={canvasRef}
          className="bm-canvas"
          style={{
            width: `${diameter}in`,
            height: `${diameter}in`,
            transform: `scale(${zoom})`,
            transformOrigin: "center",
          }}
          onPointerDown={onDeselectAll}
        >
          <div
            className="bm-safe-guide"
            style={{
              left: `${SAFE_INSET}in`,
              top: `${SAFE_INSET}in`,
              right: `${SAFE_INSET}in`,
              bottom: `${SAFE_INSET}in`,
            }}
          />
          {snapGuides.x && <div className="bm-guide-v" />}
          {snapGuides.y && <div className="bm-guide-h" />}
          {sortedLayers.map((layer) => (
            <Layer
              key={layer.id}
              layer={layer}
              selected={selectedIds.includes(layer.id)}
              soleSelected={selectedIds.length === 1 && selectedIds[0] === layer.id}
              isEditing={editingTextId === layer.id}
              layerRef={registerLayerRef(layer.id)}
              onPointerDown={onLayerPointerDown}
              onResizePointerDown={onResizePointerDown}
              onStartEditText={onStartEditText}
              onTextChange={onTextChange}
              onTextBlur={onTextBlur}
            />
          ))}
        </div>
        <div className="bm-zoom-controls no-print">
          <button onClick={() => setZoom((z) => clamp(z - 0.25, 1, 5))}>
            <ZoomOut size={14} />
          </button>
          <span className="bm-zoom-label">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => clamp(z + 0.25, 1, 5))}>
            <ZoomIn size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
