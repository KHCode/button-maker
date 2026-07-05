// Renders one text or image layer on the canvas, including its selection
// outline, resize handle, and (for text) the inline edit textarea.
export default function Layer({
  layer,
  selected,
  soleSelected,
  isEditing,
  layerRef,
  onPointerDown,
  onResizePointerDown,
  onStartEditText,
  onTextChange,
  onTextBlur,
}) {
  if (layer.type === "text") {
    return (
      <div
        ref={layerRef}
        onPointerDown={(e) => onPointerDown(e, layer)}
        onDoubleClick={() => onStartEditText(layer)}
        style={{
          position: "absolute",
          left: `${layer.x}in`,
          top: `${layer.y}in`,
          width: `${layer.width}in`,
          fontFamily: layer.fontFamily,
          fontSize: `${layer.fontSizePt}pt`,
          fontWeight: layer.fontWeight,
          fontStyle: layer.fontStyle,
          color: layer.color,
          textAlign: layer.align,
          cursor: "move",
          userSelect: "none",
          outline: selected ? "1.5px dashed #3d63dd" : "none",
          outlineOffset: "3px",
          lineHeight: `${((layer.lineHeight || 1.2) * layer.fontSizePt).toFixed(2)}pt`,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          zIndex: layer.zIndex,
        }}
      >
        {isEditing ? (
          <textarea
            autoFocus
            value={layer.content}
            onChange={(e) => onTextChange(layer.id, e.target.value)}
            onBlur={onTextBlur}
            onPointerDown={(e) => e.stopPropagation()}
            rows={2}
            style={{
              width: "100%",
              fontFamily: "inherit",
              fontSize: "inherit",
              fontWeight: "inherit",
              fontStyle: "inherit",
              color: "inherit",
              textAlign: "inherit",
              background: "rgba(61,99,221,0.06)",
              border: "none",
              outline: "none",
              resize: "none",
              padding: 0,
              lineHeight: "inherit",
            }}
          />
        ) : (
          layer.content
        )}
        {soleSelected && !isEditing && (
          <div
            onPointerDown={(e) => onResizePointerDown(e, layer)}
            className="resize-handle"
            style={{ right: -6, bottom: -6, cursor: "ew-resize" }}
          />
        )}
      </div>
    );
  }

  return (
    <div
      ref={layerRef}
      onPointerDown={(e) => onPointerDown(e, layer)}
      style={{
        position: "absolute",
        left: `${layer.x}in`,
        top: `${layer.y}in`,
        width: `${layer.width}in`,
        height: `${layer.height}in`,
        cursor: "move",
        outline: selected ? "1.5px dashed #3d63dd" : "none",
        outlineOffset: "3px",
        zIndex: layer.zIndex,
      }}
    >
      <img
        src={layer.src}
        alt=""
        draggable={false}
        style={{ width: "100%", height: "100%", objectFit: "fill", pointerEvents: "none" }}
      />
      {soleSelected && (
        <div
          onPointerDown={(e) => onResizePointerDown(e, layer)}
          className="resize-handle"
          style={{ right: -6, bottom: -6, cursor: "nwse-resize" }}
        />
      )}
    </div>
  );
}
