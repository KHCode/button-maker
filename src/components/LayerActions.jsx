import { ChevronUp, Copy, Trash2 } from "lucide-react";

export default function LayerActions({ onBringForward, onDuplicate, onDelete }) {
  return (
    <div className="bm-layer-actions">
      <button className="bm-btn" onClick={onBringForward}>
        <ChevronUp size={14} /> Front
      </button>
      <button className="bm-btn" onClick={onDuplicate}>
        <Copy size={14} /> Duplicate
      </button>
      <button className="bm-btn danger" onClick={onDelete}>
        <Trash2 size={14} /> Delete
      </button>
    </div>
  );
}
