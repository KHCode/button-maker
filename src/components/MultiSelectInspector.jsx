import { AlignHorizontalSpaceBetween, AlignVerticalSpaceBetween, Trash2 } from "lucide-react";

export default function MultiSelectInspector({ count, onDistributeHorizontal, onDistributeVertical, onDeleteSelected }) {
  return (
    <>
      <h3>{count} items selected</h3>
      <p className="bm-empty">
        Space these evenly across the finished-button margin, edge to edge with equal gaps.
      </p>
      <div className="bm-field">
        <button
          className="bm-btn"
          style={{ width: "100%", justifyContent: "center", marginBottom: 8 }}
          onClick={onDistributeHorizontal}
        >
          <AlignHorizontalSpaceBetween size={15} /> Distribute Horizontally
        </button>
        <button
          className="bm-btn"
          style={{ width: "100%", justifyContent: "center" }}
          onClick={onDistributeVertical}
        >
          <AlignVerticalSpaceBetween size={15} /> Distribute Vertically
        </button>
      </div>
      <p className="bm-empty" style={{ marginTop: 4 }}>
        Shift-click to add or remove items from the selection.
      </p>
      <div className="bm-layer-actions">
        <button className="bm-btn danger" onClick={onDeleteSelected}>
          <Trash2 size={14} /> Delete selected
        </button>
      </div>
    </>
  );
}
