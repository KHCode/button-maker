import { FilePlus } from "lucide-react";

export default function NewDesignDialog({ open, currentDesignName, onCancel, onConfirm }) {
  if (!open) return null;
  return (
    <div className="bm-modal-backdrop no-print" onPointerDown={onCancel}>
      <div className="bm-modal" onPointerDown={(e) => e.stopPropagation()}>
        <h2>Start a new design?</h2>
        <p className="bm-empty" style={{ marginBottom: 4 }}>
          This clears everything on the canvas.{" "}
          {currentDesignName
            ? "Your saved copy won't be affected, but any unsaved changes will be lost."
            : "Save first if you want to keep this design."}
        </p>
        <div className="bm-modal-actions">
          <button className="bm-btn" onClick={onCancel}>Cancel</button>
          <button className="bm-btn danger" onClick={onConfirm}>
            <FilePlus size={14} /> New Design
          </button>
        </div>
      </div>
    </div>
  );
}
