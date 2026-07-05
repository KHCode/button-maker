import {
  Type, Image as ImageIcon, Printer, Save, FolderOpen,
  Undo2, Redo2, FilePlus,
} from "lucide-react";

export default function Toolbar({
  currentDesignName,
  onNew,
  onAddText,
  onAddImage,
  fileInputRef,
  onImageUpload,
  onUndo,
  canUndo,
  onRedo,
  canRedo,
  onSave,
  onSaveAs,
  onLoad,
  statusMsg,
  onPrint,
  isPrinting,
}) {
  return (
    <div className="bm-topbar no-print">
      <div className="bm-title">Button Maker{currentDesignName ? ` · ${currentDesignName}` : ""}</div>
      <button className="bm-btn" onClick={onNew}>
        <FilePlus size={15} /> New
      </button>
      <div className="bm-divider" />
      <button className="bm-btn" onClick={onAddText}>
        <Type size={15} /> Add Text
      </button>
      <button className="bm-btn" onClick={onAddImage}>
        <ImageIcon size={15} /> Add Image
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={onImageUpload}
        style={{ display: "none" }}
      />
      <div className="bm-divider" />
      <button className="bm-btn" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
        <Undo2 size={15} />
      </button>
      <button className="bm-btn" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">
        <Redo2 size={15} />
      </button>
      <div className="bm-divider" />
      <button className="bm-btn" onClick={onSave}>
        <Save size={15} /> Save
      </button>
      <button className="bm-btn" onClick={onSaveAs}>
        <Save size={15} /> Save As
      </button>
      <button className="bm-btn" onClick={onLoad}>
        <FolderOpen size={15} /> Load
      </button>
      <div className="bm-spacer" />
      {statusMsg && <span className="bm-status">{statusMsg}</span>}
      <button className="bm-btn primary" onClick={onPrint} disabled={isPrinting}>
        <Printer size={15} /> {isPrinting ? "Preparing…" : "Print"}
      </button>
    </div>
  );
}
