export default function SaveDesignDialog({ open, name, onNameChange, onCancel, onSave }) {
  if (!open) return null;
  return (
    <div className="bm-modal-backdrop no-print" onPointerDown={onCancel}>
      <div className="bm-modal" onPointerDown={(e) => e.stopPropagation()}>
        <h2>Save design</h2>
        <div className="bm-field">
          <label>Name</label>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSave(name)}
            placeholder="e.g. Band Logo Button"
          />
        </div>
        <div className="bm-modal-actions">
          <button className="bm-btn" onClick={onCancel}>Cancel</button>
          <button className="bm-btn primary" onClick={() => onSave(name)}>Save</button>
        </div>
      </div>
    </div>
  );
}
