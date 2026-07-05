import { Trash2 } from "lucide-react";

export default function LoadDesignDialog({ open, savedDesigns, onLoad, onDelete, onClose }) {
  if (!open) return null;
  return (
    <div className="bm-modal-backdrop no-print" onPointerDown={onClose}>
      <div className="bm-modal" onPointerDown={(e) => e.stopPropagation()}>
        <h2>Load design</h2>
        <div className="bm-saved-list">
          {savedDesigns.length === 0 && <p className="bm-empty">No saved designs yet.</p>}
          {savedDesigns.map((d) => (
            <div key={d.key} className="bm-saved-item" onClick={() => onLoad(d.key)}>
              <span>{d.name}</span>
              <Trash2 size={14} color="#dc2626" onClick={(e) => onDelete(d.key, e)} />
            </div>
          ))}
        </div>
        <div className="bm-modal-actions">
          <button className="bm-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
