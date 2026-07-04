import { useState, useRef, useEffect } from "react";
import {
  Type, Image as ImageIcon, Printer, Save, FolderOpen, Trash2,
  Bold, Italic, AlignLeft, AlignCenter, AlignRight, Plus, Minus,
  Lock, Unlock, Copy, ChevronUp, ZoomIn, ZoomOut, Undo2, Redo2,
  Crop, RotateCcw, ChevronDown, Download, X, FilePlus,
  AlignHorizontalSpaceBetween, AlignVerticalSpaceBetween,
} from "lucide-react";

// ---------- constants ----------
const FONT_OPTIONS = [
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Georgia", value: "Georgia, 'Times New Roman', serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Courier New", value: "'Courier New', Courier, monospace" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Impact", value: "Impact, 'Arial Narrow Bold', sans-serif" },
  { label: "Comic Sans", value: "'Comic Neue', 'Comic Sans MS', sans-serif" },
  { label: "Brush Script", value: "'Dancing Script', 'Brush Script MT', cursive" },
];

const DEFAULT_DIAMETER = 2.625; // full artwork/cut circle, inches (2 5/8")
const FINISHED_DIAMETER = 2.25; // finished/visible button face after assembly (2 1/4")
const SAFE_INSET = (DEFAULT_DIAMETER - FINISHED_DIAMETER) / 2; // dashed guide inset, inches
const SNAP_THRESHOLD = 0.05; // inches
const MAX_HISTORY = 50;

const PAGE_W = 8.5; // Letter
const PAGE_H = 11;
const PAGE_MARGIN = 0.5;
const GUTTER = 0.25;

const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// ---------- custom font picker ----------
// Native <select>/<option> font-family styling is ignored by many browser/OS
// combinations (especially for the closed control and Chromium's native
// popup), so we render our own dropdown to guarantee each entry previews in
// its actual font.
function FontPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const current = FONT_OPTIONS.find((f) => f.value === value) || FONT_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDocDown);
    return () => document.removeEventListener("pointerdown", onDocDown);
  }, [open]);

  return (
    <div className="bm-fontpicker" ref={wrapRef}>
      <button
        type="button"
        className="bm-fontpicker-trigger"
        style={{ fontFamily: current.value }}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{current.label}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="bm-fontpicker-list">
          {FONT_OPTIONS.map((f) => (
            <div
              key={f.label}
              className={`bm-fontpicker-item ${f.value === value ? "active" : ""}`}
              style={{ fontFamily: f.value }}
              onClick={() => {
                onChange(f.value);
                setOpen(false);
              }}
            >
              {f.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- component ----------
export default function ButtonMaker() {
  const diameter = DEFAULT_DIAMETER;

  const [layers, setLayersRaw] = useState([]);
  const [pastStack, setPastStack] = useState([]);
  const [futureStack, setFutureStack] = useState([]);

  const [selectedId, setSelectedId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]); // shift-click multi-select, for distribute actions
  const [editingTextId, setEditingTextId] = useState(null);
  const [zoom, setZoom] = useState(2.5);
  const [snapGuides, setSnapGuides] = useState({ x: false, y: false });

  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const dragState = useRef(null);
  const textEditPushed = useRef(false);
  const layerRefs = useRef({});

  const [savedDesigns, setSavedDesigns] = useState([]);
  const [currentDesignName, setCurrentDesignName] = useState(null);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [showLoadDialog, setShowLoadDialog] = useState(false);
  const [showNewConfirm, setShowNewConfirm] = useState(false);
  const [saveNameInput, setSaveNameInput] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [cropState, setCropState] = useState(null);
  const cropDragRef = useRef(null);

  const selected = layers.find((l) => l.id === selectedId) || null;
  const cropLayer = cropState ? layers.find((l) => l.id === cropState.layerId) : null;
  const nextZ = () => layers.reduce((m, l) => Math.max(m, l.zIndex), 0) + 1;

  // ---------- history ----------
  const pushHistorySnapshot = () => {
    setPastStack((p) => [...p.slice(-(MAX_HISTORY - 1)), layers]);
    setFutureStack([]);
  };

  const commit = (updater) => {
    pushHistorySnapshot();
    setLayersRaw((prev) => (typeof updater === "function" ? updater(prev) : updater));
  };

  const undo = () => {
    if (pastStack.length === 0) return;
    const prevState = pastStack[pastStack.length - 1];
    setFutureStack((f) => [...f, layers]);
    setPastStack((p) => p.slice(0, -1));
    setLayersRaw(prevState);
    deselectAll();
  };

  const redo = () => {
    if (futureStack.length === 0) return;
    const nextState = futureStack[futureStack.length - 1];
    setPastStack((p) => [...p, layers]);
    setFutureStack((f) => f.slice(0, -1));
    setLayersRaw(nextState);
    deselectAll();
  };

  // ---------- layer helpers ----------
  const updateLayerDirect = (id, patch) =>
    setLayersRaw((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const updateLayer = (id, patch) =>
    commit((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const getLayerBox = (layer) => {
    if (layer.type === "image") return { w: layer.width, h: layer.height };
    const lines = Math.max(1, (layer.content || "").split("\n").length);
    const lineH = (layer.fontSizePt / 72) * (layer.lineHeight || 1.2);
    return { w: layer.width, h: lineH * lines };
  };

  // Spread the selected layers evenly across the finished-button safe area,
  // anchoring the first item's edge to the start of the margin and the last
  // item's edge to the end, with equal gaps between everything in between.
  const distributeLayers = (axis) => {
    if (selectedIds.length < 2) return;
    const sizeKey = axis === "x" ? "w" : "h";
    const items = layers
      .filter((l) => selectedIds.includes(l.id))
      .map((l) => ({ id: l.id, pos: l[axis], size: getLayerBox(l)[sizeKey] }));
    items.sort((a, b) => a.pos + a.size / 2 - (b.pos + b.size / 2));

    const containerStart = SAFE_INSET;
    const containerEnd = diameter - SAFE_INSET;
    const containerSpan = containerEnd - containerStart;
    const totalSize = items.reduce((s, item) => s + item.size, 0);
    const gap = (containerSpan - totalSize) / (items.length - 1);

    const newPosById = {};
    let cursor = containerStart;
    items.forEach((item) => {
      newPosById[item.id] = cursor;
      cursor += item.size + gap;
    });

    commit((ls) =>
      ls.map((l) => (newPosById[l.id] !== undefined ? { ...l, [axis]: newPosById[l.id] } : l))
    );
  };

  const distributeHorizontal = () => distributeLayers("x");
  const distributeVertical = () => distributeLayers("y");

  const deleteSelectedLayers = () => {
    if (selectedIds.length === 0) return;
    commit((ls) => ls.filter((l) => !selectedIds.includes(l.id)));
    deselectAll();
  };

  // ---------- layer creation ----------
  const addTextLayer = () => {
    const id = uid();
    commit((ls) => [
      ...ls,
      {
        id,
        type: "text",
        x: diameter / 2 - 0.6,
        y: diameter / 2 - 0.15,
        width: 1.2,
        content: "Your Text",
        fontFamily: FONT_OPTIONS[0].value,
        fontSizePt: 18,
        fontWeight: 400,
        fontStyle: "normal",
        lineHeight: 1.2,
        color: "#111111",
        align: "center",
        zIndex: nextZ(),
      },
    ]);
    setSelectedId(id);
  };

  const openImagePicker = () => fileInputRef.current?.click();

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const naturalAspect = img.width / img.height;
        const maxDim = diameter - 2 * SAFE_INSET;
        let w = Math.min(maxDim, 1.5);
        let h = w / naturalAspect;
        if (h > maxDim) {
          h = maxDim;
          w = h * naturalAspect;
        }
        const id = uid();
        commit((ls) => [
          ...ls,
          {
            id,
            type: "image",
            x: diameter / 2 - w / 2,
            y: diameter / 2 - h / 2,
            width: w,
            height: h,
            src: reader.result,
            originalSrc: reader.result,
            crop: null,
            naturalAspect,
            lockAspect: true,
            zIndex: nextZ(),
          },
        ]);
        setSelectedId(id);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const deleteLayer = (id) => {
    commit((ls) => ls.filter((l) => l.id !== id));
    if (selectedId === id) setSelectedId(null);
    if (editingTextId === id) setEditingTextId(null);
  };

  const duplicateLayer = (id) => {
    const l = layers.find((x) => x.id === id);
    if (!l) return;
    const copy = { ...l, id: uid(), x: l.x + 0.1, y: l.y + 0.1, zIndex: nextZ() };
    commit((ls) => [...ls, copy]);
    setSelectedId(copy.id);
  };

  const bringForward = (id) => updateLayer(id, { zIndex: nextZ() });

  // ---------- drag / resize (with lazy history + center snapping) ----------
  const onLayerPointerDown = (e, layer) => {
    e.stopPropagation();
    if (e.shiftKey) {
      setSelectedIds((ids) =>
        ids.includes(layer.id) ? ids.filter((id) => id !== layer.id) : [...ids, layer.id]
      );
      setSelectedId(layer.id);
      return; // shift-click just toggles selection membership, no drag
    }
    const alreadyMultiSelected = selectedIds.length >= 2 && selectedIds.includes(layer.id);
    if (!alreadyMultiSelected) {
      setSelectedIds([layer.id]);
    }
    setSelectedId(layer.id);
    if (editingTextId && editingTextId !== layer.id) setEditingTextId(null);
    const rect = canvasRef.current.getBoundingClientRect();

    // With exactly two layers selected, dragging one mirrors the movement
    // onto the other (opposite direction, locked to whichever axis the drag
    // is primarily along) so both stay symmetric around their shared
    // midpoint — a manual alternative to "distribute" for the common
    // two-element case.
    let linkPartnerId = null;
    let linkPartnerOrigX = 0;
    let linkPartnerOrigY = 0;
    if (alreadyMultiSelected && selectedIds.length === 2) {
      linkPartnerId = selectedIds.find((id) => id !== layer.id) || null;
      const partner = linkPartnerId ? layers.find((l) => l.id === linkPartnerId) : null;
      if (partner) {
        linkPartnerOrigX = partner.x;
        linkPartnerOrigY = partner.y;
      } else {
        linkPartnerId = null;
      }
    }

    dragState.current = {
      id: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.x,
      origY: layer.y,
      pxPerIn: rect.width / diameter,
      mode: "move",
      historyPushed: false,
      linkPartnerId,
      linkPartnerOrigX,
      linkPartnerOrigY,
      linkAxis: null,
    };
    window.addEventListener("pointermove", onDragMove);
    window.addEventListener("pointerup", onDragEnd);
  };

  const onResizePointerDown = (e, layer) => {
    e.stopPropagation();
    setSelectedId(layer.id);
    setSelectedIds([layer.id]);
    const rect = canvasRef.current.getBoundingClientRect();
    dragState.current = {
      id: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origW: layer.width,
      origH: layer.type === "image" ? layer.height : 0,
      pxPerIn: rect.width / diameter,
      mode: "resize",
      historyPushed: false,
    };
    window.addEventListener("pointermove", onDragMove);
    window.addEventListener("pointerup", onDragEnd);
  };

  const onDragMove = (e) => {
    const ds = dragState.current;
    if (!ds) return;
    if (!ds.historyPushed) {
      pushHistorySnapshot();
      ds.historyPushed = true;
    }
    const dx = (e.clientX - ds.startX) / ds.pxPerIn;
    const dy = (e.clientY - ds.startY) / ds.pxPerIn;

    if (ds.mode === "move") {
      let newX = ds.origX + dx;
      let newY = ds.origY + dy;
      const layer = layers.find((l) => l.id === ds.id);
      let snapX = false;
      let snapY = false;
      if (layer) {
        // Prefer the real rendered size (accounts for word-wrap, font
        // metrics, etc.) and only fall back to the line-count estimate if
        // the node isn't mounted yet.
        const node = layerRefs.current[ds.id];
        let box;
        if (node) {
          const nodeRect = node.getBoundingClientRect();
          box = { w: nodeRect.width / ds.pxPerIn, h: nodeRect.height / ds.pxPerIn };
        } else {
          box = getLayerBox(layer);
        }
        const centerX = newX + box.w / 2;
        const centerY = newY + box.h / 2;
        if (Math.abs(centerX - diameter / 2) < SNAP_THRESHOLD) {
          newX = diameter / 2 - box.w / 2;
          snapX = true;
        }
        if (Math.abs(centerY - diameter / 2) < SNAP_THRESHOLD) {
          newY = diameter / 2 - box.h / 2;
          snapY = true;
        }
      }
      setSnapGuides({ x: snapX, y: snapY });
      updateLayerDirect(ds.id, { x: newX, y: newY });

      if (ds.linkPartnerId) {
        const AXIS_LOCK_THRESHOLD = 0.03; // inches; avoids jitter before intent is clear
        if (!ds.linkAxis && (Math.abs(dx) > AXIS_LOCK_THRESHOLD || Math.abs(dy) > AXIS_LOCK_THRESHOLD)) {
          ds.linkAxis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
        }
        if (ds.linkAxis === "x") {
          updateLayerDirect(ds.linkPartnerId, { x: ds.linkPartnerOrigX - dx });
        } else if (ds.linkAxis === "y") {
          updateLayerDirect(ds.linkPartnerId, { y: ds.linkPartnerOrigY - dy });
        }
      }
    } else {
      setLayersRaw((ls) =>
        ls.map((l) => {
          if (l.id !== ds.id) return l;
          if (l.type === "image") {
            const newW = Math.max(0.2, ds.origW + dx);
            const newH = l.lockAspect ? newW / l.naturalAspect : Math.max(0.2, ds.origH + dy);
            return { ...l, width: newW, height: newH };
          }
          return { ...l, width: Math.max(0.3, ds.origW + dx) };
        })
      );
    }
  };

  const onDragEnd = () => {
    dragState.current = null;
    setSnapGuides({ x: false, y: false });
    window.removeEventListener("pointermove", onDragMove);
    window.removeEventListener("pointerup", onDragEnd);
  };

  const deselectAll = () => {
    setSelectedId(null);
    setSelectedIds([]);
    setEditingTextId(null);
  };

  const startNewDesign = () => {
    setLayersRaw([]);
    setPastStack([]);
    setFutureStack([]);
    deselectAll();
    setCurrentDesignName(null);
    setShowNewConfirm(false);
    flash("Started a new design");
  };

  const handleNewClick = () => {
    if (layers.length === 0) {
      startNewDesign();
    } else {
      setShowNewConfirm(true);
    }
  };

  // keyboard shortcuts: undo/redo + delete
  useEffect(() => {
    const onKey = (e) => {
      const active = document.activeElement;
      const isTyping = active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA");
      if ((e.ctrlKey || e.metaKey) && !isTyping) {
        const k = e.key.toLowerCase();
        if (k === "z" && !e.shiftKey) {
          e.preventDefault();
          undo();
          return;
        }
        if ((k === "z" && e.shiftKey) || k === "y") {
          e.preventDefault();
          redo();
          return;
        }
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedIds.length > 0 && !editingTextId && !isTyping) {
        if (selectedIds.length > 1) deleteSelectedLayers();
        else deleteLayer(selectedIds[0]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, selectedIds, editingTextId, layers, pastStack, futureStack]);

  // ---------- image cropping ----------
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

  // ---------- storage ----------
  const refreshSavedList = async () => {
    try {
      const res = await window.storage.list("design:", false);
      setSavedDesigns((res?.keys || []).map((k) => ({ key: k, name: k.replace(/^design:/, "") })));
    } catch (err) {
      // no saved designs yet
    }
  };

  useEffect(() => {
    refreshSavedList();
  }, []);

  const flash = (msg) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), 2500);
  };

  const saveDesign = async (name) => {
    if (!name.trim()) return;
    const key = `design:${name.trim()}`;
    try {
      const res = await window.storage.set(key, JSON.stringify({ diameter, layers }), false);
      if (res) {
        flash(`Saved "${name.trim()}"`);
        setCurrentDesignName(name.trim());
        refreshSavedList();
      } else {
        flash("Save failed — try again.");
      }
    } catch (err) {
      flash("Save failed — try again.");
    }
    setShowSaveDialog(false);
    setSaveNameInput("");
  };

  const handleSaveClick = () => {
    if (currentDesignName) {
      saveDesign(currentDesignName);
    } else {
      setSaveNameInput("");
      setShowSaveDialog(true);
    }
  };

  const handleSaveAsClick = () => {
    setSaveNameInput(currentDesignName || "");
    setShowSaveDialog(true);
  };

  const loadDesign = async (key) => {
    try {
      const res = await window.storage.get(key, false);
      if (res) {
        const data = JSON.parse(res.value);
        setLayersRaw(data.layers || []);
        setPastStack([]);
        setFutureStack([]);
        deselectAll();
        const name = key.replace(/^design:/, "");
        setCurrentDesignName(name);
        flash(`Loaded "${name}"`);
      }
    } catch (err) {
      flash("Couldn't load that design.");
    }
    setShowLoadDialog(false);
  };

  const deleteDesign = async (key, e) => {
    e.stopPropagation();
    try {
      await window.storage.delete(key, false);
      if (currentDesignName === key.replace(/^design:/, "")) setCurrentDesignName(null);
      refreshSavedList();
    } catch (err) {
      // ignore
    }
  };

  // ---------- print grid math ----------
  const usableW = PAGE_W - 2 * PAGE_MARGIN;
  const usableH = PAGE_H - 2 * PAGE_MARGIN;
  const cols = Math.max(1, Math.floor((usableW + GUTTER) / (diameter + GUTTER)));
  const rows = Math.max(1, Math.floor((usableH + GUTTER) / (diameter + GUTTER)));
  const totalCopies = cols * rows;
  const gridW = cols * diameter + (cols - 1) * GUTTER;
  const gridH = rows * diameter + (rows - 1) * GUTTER;
  const marginLeft = (PAGE_W - gridW) / 2;
  const marginTop = (PAGE_H - gridH) / 2;

  // Dashed cut-guide lines centered in the gutter between adjacent copies,
  // spanning the full sheet so they're easy to follow with scissors/a blade.
  const vGuideLines = Array.from({ length: Math.max(0, cols - 1) }, (_, c) =>
    marginLeft + c * (diameter + GUTTER) + diameter + GUTTER / 2
  );
  const hGuideLines = Array.from({ length: Math.max(0, rows - 1) }, (_, r) =>
    marginTop + r * (diameter + GUTTER) + diameter + GUTTER / 2
  );

  // ---------- PDF export ----------
  // Text is captured from the live, actually-rendered editor DOM (so the
  // real font is used, exactly as shown on screen) via html2canvas — but
  // rather than trusting html2canvas's own idea of *where* the text sits
  // within that capture (the part that's been buggy), we scan the resulting
  // pixels ourselves to find the true ink bounding box, crop tightly to it,
  // and place that trimmed image using coordinates we compute directly from
  // the layer's own position/alignment. That keeps html2canvas responsible
  // only for "draw these glyphs in this font" and nothing about positioning.
  const loadScript = (src) =>
    new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement("script");
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.body.appendChild(s);
    });

  const ensurePdfLibs = async () => {
    if (!window.html2canvas) {
      await loadScript("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js");
    }
    if (!(window.jspdf && window.jspdf.jsPDF)) {
      await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
    }
  };

  // Preload as soon as the app mounts, so by the time the person clicks
  // Print there's less async work between their click and the download —
  // long async gaps can cause a sandboxed preview frame to drop a
  // programmatic download entirely.
  useEffect(() => {
    ensurePdfLibs().catch(() => {});
  }, []);

  const [isPrinting, setIsPrinting] = useState(false);
  const [pdfReady, setPdfReady] = useState(null); // { url, filename }

  useEffect(() => {
    return () => {
      if (pdfReady) URL.revokeObjectURL(pdfReady.url);
    };
  }, [pdfReady]);

  // Font fallback used only if a text layer's live node can't be captured
  // for some reason (jsPDF's built-in fonts are just Helvetica/Times/Courier,
  // so this is an approximation of last resort, not the normal path).
  const PDF_FONT_MAP = {
    "Arial, Helvetica, sans-serif": "helvetica",
    "Georgia, 'Times New Roman', serif": "times",
    "'Times New Roman', Times, serif": "times",
    "'Courier New', Courier, monospace": "courier",
    "Verdana, Geneva, sans-serif": "helvetica",
    "Impact, 'Arial Narrow Bold', sans-serif": "helvetica",
    "'Comic Neue', 'Comic Sans MS', sans-serif": "helvetica",
    "'Dancing Script', 'Brush Script MT', cursive": "times",
  };

  const hexToRgb = (hex) => {
    const clean = (hex || "#111111").replace("#", "");
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const n = parseInt(full, 16) || 0;
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  };

  const drawTextLayerFallback = (pdf, layer, originX, originY) => {
    const family = PDF_FONT_MAP[layer.fontFamily] || "helvetica";
    const bold = layer.fontWeight === 700;
    const italic = layer.fontStyle === "italic";
    const style = bold && italic ? "bolditalic" : bold ? "bold" : italic ? "italic" : "normal";
    pdf.setFont(family, style);
    pdf.setFontSize(layer.fontSizePt);
    const { r, g, b } = hexToRgb(layer.color);
    pdf.setTextColor(r, g, b);
    const lines = pdf.splitTextToSize(layer.content || "", layer.width);
    const lineHeightIn = (layer.fontSizePt / 72) * (layer.lineHeight || 1.2);
    const boxLeft = originX + layer.x;
    const boxTop = originY + layer.y;
    let x = boxLeft;
    if (layer.align === "center") x = boxLeft + layer.width / 2;
    else if (layer.align === "right") x = boxLeft + layer.width;
    lines.forEach((line, i) => {
      pdf.text(line, x, boxTop + i * lineHeightIn, { align: layer.align, baseline: "top" });
    });
  };

  const drawImageLayer = (pdf, layer, originX, originY) => {
    const match = /^data:image\/(\w+);/.exec(layer.src || "");
    let fmt = (match && match[1] ? match[1] : "png").toUpperCase();
    if (fmt === "JPG") fmt = "JPEG";
    try {
      pdf.addImage(layer.src, fmt, originX + layer.x, originY + layer.y, layer.width, layer.height);
    } catch (err) {
      pdf.addImage(layer.src, "PNG", originX + layer.x, originY + layer.y, layer.width, layer.height);
    }
  };

  const TEXT_CAPTURE_SCALE = 6; // high-res so raster text stays crisp when printed
  const CAPTURE_PPI = 96 * TEXT_CAPTURE_SCALE;

  // Rasterize one text layer's live DOM node with its real font, then find
  // the tight bounding box of actual ink (non-transparent pixels) so we can
  // discard whatever padding/leading html2canvas added around it.
  const captureTextInk = async (layer) => {
    const node = layerRefs.current[layer.id];
    if (!node || !(layer.content || "").trim()) return null;
    // Passing custom width/height/windowWidth/windowHeight to html2canvas
    // (tried previously to fix a truncation bug) turned out to sometimes
    // shift the actually-rendered content outside the specified capture
    // region entirely. Safer fix: temporarily make the real DOM box tall
    // enough for the fully-wrapped text (including descenders) via a normal
    // style change, then let html2canvas use its ordinary default capture
    // behavior on that correctly-sized box — no special options needed.
    const prevHeight = node.style.height;
    const prevOverflow = node.style.overflow;
    try {
      const liveH = node.offsetHeight;
      node.style.height = `${Math.ceil(liveH * 1.6) + 60}px`;
      node.style.overflow = "visible";
      await new Promise((res) => requestAnimationFrame(res));

      const canvas = await window.html2canvas(node, {
        backgroundColor: null,
        scale: TEXT_CAPTURE_SCALE,
        useCORS: true,
      });
      const { width, height } = canvas;
      if (!width || !height) return null;
      const ctx = canvas.getContext("2d");
      const data = ctx.getImageData(0, 0, width, height).data;
      // A low threshold matters here: thin, anti-aliased edges — like the
      // tip of a descender tail on a 'y' or 'g' — can have very low alpha,
      // and a stricter threshold was clipping them as "not real ink".
      const ALPHA_THRESHOLD = 1;
      let minX = width, minY = height, maxX = -1, maxY = -1;
      for (let y = 0; y < height; y++) {
        const rowStart = y * width * 4;
        for (let x = 0; x < width; x++) {
          if (data[rowStart + x * 4 + 3] > ALPHA_THRESHOLD) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX || maxY < minY) return null;
      // A couple of extra pixels of padding on every side, clamped to the
      // canvas bounds, as further insurance against clipping faint edges.
      const PAD = 3;
      const cropX = Math.max(0, minX - PAD);
      const cropY = Math.max(0, minY - PAD);
      const cropX2 = Math.min(width - 1, maxX + PAD);
      const cropY2 = Math.min(height - 1, maxY + PAD);
      const inkW = cropX2 - cropX + 1;
      const inkH = cropY2 - cropY + 1;
      const cropCanvas = document.createElement("canvas");
      cropCanvas.width = inkW;
      cropCanvas.height = inkH;
      cropCanvas.getContext("2d").drawImage(canvas, cropX, cropY, inkW, inkH, 0, 0, inkW, inkH);
      return {
        dataUrl: cropCanvas.toDataURL("image/png"),
        inkWIn: inkW / CAPTURE_PPI,
        inkHIn: inkH / CAPTURE_PPI,
        // Horizontal offset within the original capture — the box's own
        // top-left corner is exactly (layer.x, layer.y), so this tells us
        // exactly how far the ink sits from that corner. This has proven
        // reliable for horizontal placement (preserves alignment + any
        // small left-bearing).
        offsetXIn: cropX / CAPTURE_PPI,
        // For vertical placement we deliberately do NOT use the equivalent
        // raw crop offset — once the box's CSS height is artificially
        // increased (see below, to avoid truncating descenders), that
        // offset stopped reliably matching the on-screen leading and
        // overcorrected the position. Instead we rely on the CSS spec
        // guarantee that a line box's leading is split evenly above and
        // below its content, which means the ink block should sit
        // essentially centered within the *natural* (un-enlarged) box
        // height — matching what the live editor actually shows.
        naturalHeightIn: liveH / 96,
      };
    } catch (err) {
      return null;
    } finally {
      node.style.height = prevHeight;
      node.style.overflow = prevOverflow;
    }
  };

  const placeTextInk = (pdf, layer, ink, originX, originY) => {
    const placeX = originX + layer.x + ink.offsetXIn;
    const placeY = originY + layer.y + (ink.naturalHeightIn - ink.inkHIn) / 2;
    pdf.addImage(ink.dataUrl, "PNG", placeX, placeY, ink.inkWIn, ink.inkHIn);
  };

  const doPrint = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    if (pdfReady) {
      URL.revokeObjectURL(pdfReady.url);
      setPdfReady(null);
    }
    flash(`Preparing ${totalCopies} ${totalCopies === 1 ? "copy" : "copies"} as a PDF…`);
    try {
      await ensurePdfLibs();
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      // Capture at true 100% scale and with nothing selected, so nothing
      // extra (selection outline, resize handle, edit textarea) ends up in
      // the rasterized text, and the CSS transform used for the on-screen
      // zoom control doesn't factor into the capture.
      deselectAll();
      const originalZoom = zoom;
      if (zoom !== 1) setZoom(1);
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));

      const textInkById = {};
      for (const layer of layers) {
        if (layer.type === "text") {
          textInkById[layer.id] = await captureTextInk(layer);
        }
      }

      if (zoom !== originalZoom) setZoom(originalZoom);

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ unit: "in", format: "letter", orientation: "portrait" });
      const sortedLayers = [...layers].sort((a, b) => a.zIndex - b.zIndex);

      for (let i = 0; i < totalCopies; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const originX = marginLeft + c * (diameter + GUTTER);
        const originY = marginTop + r * (diameter + GUTTER);

        pdf.setDrawColor(187, 187, 187);
        pdf.setLineWidth(0.5 / 72);
        pdf.circle(originX + diameter / 2, originY + diameter / 2, diameter / 2, "S");

        sortedLayers.forEach((layer) => {
          if (layer.type === "image") {
            drawImageLayer(pdf, layer, originX, originY);
            return;
          }
          const ink = textInkById[layer.id];
          if (ink) placeTextInk(pdf, layer, ink, originX, originY);
          else drawTextLayerFallback(pdf, layer, originX, originY);
        });
      }

      pdf.setDrawColor(170, 170, 170);
      pdf.setLineWidth(0.75 / 72);
      if (pdf.setLineDashPattern) pdf.setLineDashPattern([3 / 72, 2 / 72], 0);
      vGuideLines.forEach((x) => pdf.line(x, 0, x, PAGE_H));
      hGuideLines.forEach((y) => pdf.line(0, y, PAGE_W, y));
      if (pdf.setLineDashPattern) pdf.setLineDashPattern([], 0);

      const blob = pdf.output("blob");
      const filename = "button-print-sheet.pdf";
      const url = URL.createObjectURL(blob);

      // Try an automatic download first — this works when the browser still
      // considers the click "fresh" enough. If it's silently dropped (the
      // common failure mode after async work), the visible link below is a
      // guaranteed fallback since clicking it is its own fresh user gesture.
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      setPdfReady({ url, filename });
      flash("PDF ready — see the download link below if it didn't start automatically.");
    } catch (err) {
      flash("PDF export failed — try again.");
    } finally {
      setIsPrinting(false);
    }
  };

  // ---------- render helper (shared by editor + print copies) ----------
  const renderLayers = (interactive) =>
    [...layers]
      .sort((a, b) => a.zIndex - b.zIndex)
      .map((layer) => {
        if (layer.type === "text") {
          const isEditing = interactive && editingTextId === layer.id;
          return (
            <div
              key={layer.id}
              ref={interactive ? (el) => { if (el) layerRefs.current[layer.id] = el; } : undefined}
              onPointerDown={interactive ? (e) => onLayerPointerDown(e, layer) : undefined}
              onDoubleClick={
                interactive
                  ? () => {
                      textEditPushed.current = false;
                      setEditingTextId(layer.id);
                      setSelectedId(layer.id);
                      setSelectedIds([layer.id]);
                    }
                  : undefined
              }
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
                cursor: interactive ? "move" : "default",
                userSelect: "none",
                outline: interactive && selectedIds.includes(layer.id) ? "1.5px dashed #3d63dd" : "none",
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
                  onChange={(e) => {
                    if (!textEditPushed.current) {
                      pushHistorySnapshot();
                      textEditPushed.current = true;
                    }
                    updateLayerDirect(layer.id, { content: e.target.value });
                  }}
                  onBlur={() => setEditingTextId(null)}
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
              {interactive && selectedIds.length === 1 && selectedIds[0] === layer.id && !isEditing && (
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
            key={layer.id}
            ref={interactive ? (el) => { if (el) layerRefs.current[layer.id] = el; } : undefined}
            onPointerDown={interactive ? (e) => onLayerPointerDown(e, layer) : undefined}
            style={{
              position: "absolute",
              left: `${layer.x}in`,
              top: `${layer.y}in`,
              width: `${layer.width}in`,
              height: `${layer.height}in`,
              cursor: interactive ? "move" : "default",
              outline: interactive && selectedIds.includes(layer.id) ? "1.5px dashed #3d63dd" : "none",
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
            {interactive && selectedIds.length === 1 && selectedIds[0] === layer.id && (
              <div
                onPointerDown={(e) => onResizePointerDown(e, layer)}
                className="resize-handle"
                style={{ right: -6, bottom: -6, cursor: "nwse-resize" }}
              />
            )}
          </div>
        );
      });

  // ---------- UI ----------
  return (
    <div className="bm-app">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Comic+Neue:wght@400;700&family=Dancing+Script:wght@400;700&display=swap');

        .bm-app { display:flex; flex-direction:column; height:100vh; background:#eef0f3;
          color:#1f2430; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; }
        .bm-topbar { display:flex; align-items:center; gap:8px; padding:10px 16px;
          background:#ffffff; border-bottom:1px solid #dde1e6; flex-wrap:wrap; }
        .bm-title { font-weight:700; font-size:15px; margin-right:12px; letter-spacing:0.2px; }
        .bm-btn { display:flex; align-items:center; gap:6px; padding:7px 12px; border-radius:7px;
          border:1px solid #dde1e6; background:#fff; color:#1f2430; font-size:13px; cursor:pointer; }
        .bm-btn:hover { background:#f4f6fb; }
        .bm-btn:disabled { opacity:0.4; cursor:not-allowed; }
        .bm-btn:disabled:hover { background:#fff; }
        .bm-btn.primary { background:#3d63dd; border-color:#3d63dd; color:#fff; }
        .bm-btn.primary:hover { background:#3455bd; }
        .bm-btn.danger { color:#dc2626; border-color:#f3d0cf; }
        .bm-btn.danger:hover { background:#fdf1f1; }
        .bm-divider { width:1px; align-self:stretch; background:#e5e8ec; margin:0 2px; }
        .bm-spacer { flex:1; }
        .bm-status { font-size:12px; color:#3d63dd; }
        .bm-download-banner { display:flex; align-items:center; gap:10px; padding:9px 16px;
          background:#eef6ec; border-bottom:1px solid #cfe8c8; color:#276b1f; font-size:13px; }
        .bm-download-link { color:#3d63dd; font-weight:600; text-decoration:underline; cursor:pointer; }
        .bm-main { flex:1; display:flex; overflow:hidden; }
        .bm-stage { flex:1; overflow:auto; display:flex; align-items:center; justify-content:center;
          padding:60px; }
        .bm-canvas-outer { position:relative; }
        .bm-canvas { position:relative; border-radius:50%; background:#ffffff;
          border:1px solid #9aa0a8; overflow:hidden; box-shadow:0 4px 18px rgba(0,0,0,0.12); }
        .bm-safe-guide { position:absolute; border-radius:50%; border:1.5px dashed #d33; pointer-events:none; }
        .bm-guide-v { position:absolute; left:50%; top:0; bottom:0; width:0; border-left:1px dashed #10b981; pointer-events:none; z-index:999; }
        .bm-guide-h { position:absolute; top:50%; left:0; right:0; height:0; border-top:1px dashed #10b981; pointer-events:none; z-index:999; }
        .resize-handle { position:absolute; width:12px; height:12px; background:#3d63dd; border-radius:3px; }
        .bm-zoom-controls { position:absolute; bottom:-46px; left:50%; transform:translateX(-50%);
          display:flex; align-items:center; gap:4px; background:#fff; border:1px solid #dde1e6;
          border-radius:8px; padding:4px; }
        .bm-zoom-controls button { border:none; background:transparent; padding:6px; border-radius:6px;
          cursor:pointer; display:flex; }
        .bm-zoom-controls button:hover { background:#f0f2f6; }
        .bm-zoom-label { font-size:12px; width:40px; text-align:center; color:#6b7280; }
        .bm-panel { width:280px; background:#fff; border-left:1px solid #dde1e6; padding:16px;
          overflow-y:auto; }
        .bm-panel h3 { font-size:12px; text-transform:uppercase; letter-spacing:0.06em; color:#6b7280;
          margin:0 0 12px; }
        .bm-empty { font-size:13px; color:#9ca3af; line-height:1.5; }
        .bm-field { margin-bottom:14px; }
        .bm-field label { display:block; font-size:12px; color:#6b7280; margin-bottom:5px; }
        .bm-field select, .bm-field input[type=text] { width:100%; padding:7px 8px; border-radius:6px;
          border:1px solid #dde1e6; font-size:13px; background:#fff; }
        .bm-row { display:flex; gap:6px; }
        .bm-toggle-group { display:flex; gap:4px; }
        .bm-toggle { flex:1; display:flex; align-items:center; justify-content:center; padding:7px;
          border:1px solid #dde1e6; border-radius:6px; background:#fff; cursor:pointer; }
        .bm-toggle.active { background:#e7ecfc; border-color:#3d63dd; color:#3d63dd; }
        .bm-stepper { display:flex; align-items:center; gap:6px; }
        .bm-stepper button { width:28px; height:28px; border-radius:6px; border:1px solid #dde1e6;
          background:#fff; cursor:pointer; display:flex; align-items:center; justify-content:center; }
        .bm-stepper span { font-size:13px; width:48px; text-align:center; }
        .bm-color-input { width:36px; height:30px; border-radius:6px; border:1px solid #dde1e6;
          padding:0; cursor:pointer; }
        .bm-fontpicker { position:relative; }
        .bm-fontpicker-trigger { width:100%; display:flex; align-items:center; justify-content:space-between;
          padding:7px 8px; border-radius:6px; border:1px solid #dde1e6; background:#fff; font-size:14px;
          cursor:pointer; text-align:left; color:#1f2430; }
        .bm-fontpicker-trigger:hover { background:#f8f9fb; }
        .bm-fontpicker-list { position:absolute; top:calc(100% + 4px); left:0; right:0; background:#fff;
          border:1px solid #dde1e6; border-radius:8px; box-shadow:0 8px 24px rgba(0,0,0,0.14); z-index:30;
          max-height:240px; overflow-y:auto; }
        .bm-fontpicker-item { padding:9px 10px; font-size:15px; cursor:pointer; }
        .bm-fontpicker-item:hover { background:#f4f6fb; }
        .bm-fontpicker-item.active { background:#e7ecfc; color:#3d63dd; }
        .bm-layer-actions { display:flex; gap:6px; margin-top:16px; flex-wrap:wrap; }
        .bm-modal-backdrop { position:fixed; inset:0; background:rgba(20,22,30,0.4); display:flex;
          align-items:center; justify-content:center; z-index:50; }
        .bm-modal { background:#fff; border-radius:12px; padding:22px; width:360px; max-width:90vw;
          box-shadow:0 20px 60px rgba(0,0,0,0.25); }
        .bm-modal h2 { margin:0 0 14px; font-size:16px; }
        .bm-saved-list { max-height:260px; overflow-y:auto; margin:10px 0; }
        .bm-saved-item { display:flex; align-items:center; gap:8px;
          padding:9px 10px; border:1px solid #eceff2; border-radius:7px; margin-bottom:6px; cursor:pointer; }
        .bm-saved-item:hover { background:#f6f8fb; }
        .bm-saved-item span { flex:1; font-size:13px; }
        .bm-modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:16px; }
      `}</style>

      {/* ---------- top bar ---------- */}
      <div className="bm-topbar no-print">
        <div className="bm-title">Button Maker{currentDesignName ? ` · ${currentDesignName}` : ""}</div>
        <button className="bm-btn" onClick={handleNewClick}>
          <FilePlus size={15} /> New
        </button>
        <div className="bm-divider" />
        <button className="bm-btn" onClick={addTextLayer}>
          <Type size={15} /> Add Text
        </button>
        <button className="bm-btn" onClick={openImagePicker}>
          <ImageIcon size={15} /> Add Image
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          style={{ display: "none" }}
        />
        <div className="bm-divider" />
        <button className="bm-btn" onClick={undo} disabled={pastStack.length === 0} title="Undo (Ctrl+Z)">
          <Undo2 size={15} />
        </button>
        <button className="bm-btn" onClick={redo} disabled={futureStack.length === 0} title="Redo (Ctrl+Shift+Z)">
          <Redo2 size={15} />
        </button>
        <div className="bm-divider" />
        <button className="bm-btn" onClick={handleSaveClick}>
          <Save size={15} /> Save
        </button>
        <button className="bm-btn" onClick={handleSaveAsClick}>
          <Save size={15} /> Save As
        </button>
        <button className="bm-btn" onClick={() => { refreshSavedList(); setShowLoadDialog(true); }}>
          <FolderOpen size={15} /> Load
        </button>
        <div className="bm-spacer" />
        {statusMsg && <span className="bm-status">{statusMsg}</span>}
        <button className="bm-btn primary" onClick={doPrint} disabled={isPrinting}>
          <Printer size={15} /> {isPrinting ? "Preparing…" : "Print"}
        </button>
      </div>

      {pdfReady && (
        <div className="bm-download-banner no-print">
          <Download size={15} />
          <span>Your PDF is ready.</span>
          <a
            href={pdfReady.url}
            download={pdfReady.filename}
            className="bm-download-link"
            onClick={() => setTimeout(() => setPdfReady(null), 300)}
          >
            Download {pdfReady.filename}
          </a>
          <div className="bm-spacer" />
          <button className="bm-btn" onClick={() => { URL.revokeObjectURL(pdfReady.url); setPdfReady(null); }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* ---------- main editor ---------- */}
      <div className="bm-main">
        <div className="bm-stage" onPointerDown={deselectAll}>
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
              onPointerDown={deselectAll}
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
              {renderLayers(true)}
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

        {/* ---------- inspector panel ---------- */}
        <div className="bm-panel no-print">
          {selectedIds.length >= 2 && (
            <>
              <h3>{selectedIds.length} items selected</h3>
              <p className="bm-empty">
                Space these evenly across the finished-button margin, edge to edge with equal gaps.
              </p>
              <div className="bm-field">
                <button
                  className="bm-btn"
                  style={{ width: "100%", justifyContent: "center", marginBottom: 8 }}
                  onClick={distributeHorizontal}
                >
                  <AlignHorizontalSpaceBetween size={15} /> Distribute Horizontally
                </button>
                <button
                  className="bm-btn"
                  style={{ width: "100%", justifyContent: "center" }}
                  onClick={distributeVertical}
                >
                  <AlignVerticalSpaceBetween size={15} /> Distribute Vertically
                </button>
              </div>
              <p className="bm-empty" style={{ marginTop: 4 }}>
                Shift-click to add or remove items from the selection.
              </p>
              <div className="bm-layer-actions">
                <button className="bm-btn danger" onClick={deleteSelectedLayers}>
                  <Trash2 size={14} /> Delete selected
                </button>
              </div>
            </>
          )}

          {selectedIds.length <= 1 && !selected && (
            <>
              <h3>Design</h3>
              <p className="bm-empty">
                {DEFAULT_DIAMETER}" artwork circle for a {FINISHED_DIAMETER}" finished button.
                Select a layer to edit it, or add text / an image from the toolbar.
                The dashed circle marks the finished, visible face — keep anything important inside
                it, since the area between the two circles gets folded under during assembly.
                Drag a layer near the center for a snap guide. Shift-click layers to multi-select
                them for the distribute tools — with exactly two selected, dragging one mirrors
                the move onto the other so they stay symmetric.
              </p>
            </>
          )}

          {selectedIds.length <= 1 && selected && selected.type === "text" && (
            <>
              <h3>Text</h3>
              <div className="bm-field">
                <label>Font</label>
                <FontPicker
                  value={selected.fontFamily}
                  onChange={(v) => updateLayer(selected.id, { fontFamily: v })}
                />
              </div>

              <div className="bm-field">
                <label>Size (pt)</label>
                <div className="bm-stepper">
                  <button onClick={() => updateLayer(selected.id, { fontSizePt: clamp(selected.fontSizePt - 1, 6, 96) })}>
                    <Minus size={13} />
                  </button>
                  <span>{selected.fontSizePt}</span>
                  <button onClick={() => updateLayer(selected.id, { fontSizePt: clamp(selected.fontSizePt + 1, 6, 96) })}>
                    <Plus size={13} />
                  </button>
                </div>
              </div>

              <div className="bm-field">
                <label>Line spacing</label>
                <div className="bm-stepper">
                  <button onClick={() => updateLayer(selected.id, { lineHeight: clamp(+((selected.lineHeight || 1.2) - 0.1).toFixed(2), 0.8, 3) })}>
                    <Minus size={13} />
                  </button>
                  <span>{(selected.lineHeight || 1.2).toFixed(2)}</span>
                  <button onClick={() => updateLayer(selected.id, { lineHeight: clamp(+((selected.lineHeight || 1.2) + 0.1).toFixed(2), 0.8, 3) })}>
                    <Plus size={13} />
                  </button>
                </div>
              </div>

              <div className="bm-field">
                <label>Style</label>
                <div className="bm-toggle-group">
                  <div
                    className={`bm-toggle ${selected.fontWeight === 700 ? "active" : ""}`}
                    onClick={() => updateLayer(selected.id, { fontWeight: selected.fontWeight === 700 ? 400 : 700 })}
                  >
                    <Bold size={15} />
                  </div>
                  <div
                    className={`bm-toggle ${selected.fontStyle === "italic" ? "active" : ""}`}
                    onClick={() => updateLayer(selected.id, { fontStyle: selected.fontStyle === "italic" ? "normal" : "italic" })}
                  >
                    <Italic size={15} />
                  </div>
                </div>
              </div>

              <div className="bm-field">
                <label>Align</label>
                <div className="bm-toggle-group">
                  {[
                    { v: "left", Icon: AlignLeft },
                    { v: "center", Icon: AlignCenter },
                    { v: "right", Icon: AlignRight },
                  ].map(({ v, Icon }) => (
                    <div
                      key={v}
                      className={`bm-toggle ${selected.align === v ? "active" : ""}`}
                      onClick={() => updateLayer(selected.id, { align: v })}
                    >
                      <Icon size={15} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="bm-field">
                <label>Color</label>
                <input
                  type="color"
                  className="bm-color-input"
                  value={selected.color}
                  onChange={(e) => updateLayer(selected.id, { color: e.target.value })}
                />
              </div>

              <div className="bm-field">
                <label>Box width (in)</label>
                <div className="bm-stepper">
                  <button onClick={() => updateLayer(selected.id, { width: clamp(+(selected.width - 0.1).toFixed(2), 0.3, diameter) })}>
                    <Minus size={13} />
                  </button>
                  <span>{selected.width.toFixed(2)}</span>
                  <button onClick={() => updateLayer(selected.id, { width: clamp(+(selected.width + 0.1).toFixed(2), 0.3, diameter) })}>
                    <Plus size={13} />
                  </button>
                </div>
              </div>
            </>
          )}

          {selectedIds.length <= 1 && selected && selected.type === "image" && (
            <>
              <h3>Image</h3>
              <div className="bm-field">
                <label>Width (in)</label>
                <div className="bm-stepper">
                  <button onClick={() => {
                    const w = clamp(+(selected.width - 0.1).toFixed(2), 0.2, diameter);
                    const h = selected.lockAspect ? +(w / selected.naturalAspect).toFixed(2) : selected.height;
                    updateLayer(selected.id, { width: w, height: h });
                  }}><Minus size={13} /></button>
                  <span>{selected.width.toFixed(2)}</span>
                  <button onClick={() => {
                    const w = clamp(+(selected.width + 0.1).toFixed(2), 0.2, diameter);
                    const h = selected.lockAspect ? +(w / selected.naturalAspect).toFixed(2) : selected.height;
                    updateLayer(selected.id, { width: w, height: h });
                  }}><Plus size={13} /></button>
                </div>
              </div>
              <div className="bm-field">
                <label>Height (in)</label>
                <div className="bm-stepper">
                  <button onClick={() => {
                    const h = clamp(+(selected.height - 0.1).toFixed(2), 0.2, diameter);
                    const w = selected.lockAspect ? +(h * selected.naturalAspect).toFixed(2) : selected.width;
                    updateLayer(selected.id, { height: h, width: w });
                  }}><Minus size={13} /></button>
                  <span>{selected.height.toFixed(2)}</span>
                  <button onClick={() => {
                    const h = clamp(+(selected.height + 0.1).toFixed(2), 0.2, diameter);
                    const w = selected.lockAspect ? +(h * selected.naturalAspect).toFixed(2) : selected.width;
                    updateLayer(selected.id, { height: h, width: w });
                  }}><Plus size={13} /></button>
                </div>
              </div>
              <div className="bm-field">
                <label>Aspect ratio</label>
                <div
                  className={`bm-toggle ${selected.lockAspect ? "active" : ""}`}
                  style={{ width: 44 }}
                  onClick={() => updateLayer(selected.id, { lockAspect: !selected.lockAspect })}
                >
                  {selected.lockAspect ? <Lock size={15} /> : <Unlock size={15} />}
                </div>
              </div>
              <div className="bm-field">
                <button className="bm-btn" style={{ width: "100%", justifyContent: "center" }} onClick={() => openCrop(selected)}>
                  <Crop size={14} /> Crop image
                </button>
              </div>
            </>
          )}

          {selectedIds.length <= 1 && selected && (
            <div className="bm-layer-actions">
              <button className="bm-btn" onClick={() => bringForward(selected.id)}>
                <ChevronUp size={14} /> Front
              </button>
              <button className="bm-btn" onClick={() => duplicateLayer(selected.id)}>
                <Copy size={14} /> Duplicate
              </button>
              <button className="bm-btn danger" onClick={() => deleteLayer(selected.id)}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ---------- new design confirmation ---------- */}
      {showNewConfirm && (
        <div className="bm-modal-backdrop no-print" onPointerDown={() => setShowNewConfirm(false)}>
          <div className="bm-modal" onPointerDown={(e) => e.stopPropagation()}>
            <h2>Start a new design?</h2>
            <p className="bm-empty" style={{ marginBottom: 4 }}>
              This clears everything on the canvas.{" "}
              {currentDesignName
                ? "Your saved copy won't be affected, but any unsaved changes will be lost."
                : "Save first if you want to keep this design."}
            </p>
            <div className="bm-modal-actions">
              <button className="bm-btn" onClick={() => setShowNewConfirm(false)}>Cancel</button>
              <button className="bm-btn danger" onClick={startNewDesign}>
                <FilePlus size={14} /> New Design
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- save dialog ---------- */}
      {showSaveDialog && (
        <div className="bm-modal-backdrop no-print" onPointerDown={() => setShowSaveDialog(false)}>
          <div className="bm-modal" onPointerDown={(e) => e.stopPropagation()}>
            <h2>Save design</h2>
            <div className="bm-field">
              <label>Name</label>
              <input
                type="text"
                autoFocus
                value={saveNameInput}
                onChange={(e) => setSaveNameInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveDesign(saveNameInput)}
                placeholder="e.g. Band Logo Button"
              />
            </div>
            <div className="bm-modal-actions">
              <button className="bm-btn" onClick={() => setShowSaveDialog(false)}>Cancel</button>
              <button className="bm-btn primary" onClick={() => saveDesign(saveNameInput)}>Save</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- load dialog ---------- */}
      {showLoadDialog && (
        <div className="bm-modal-backdrop no-print" onPointerDown={() => setShowLoadDialog(false)}>
          <div className="bm-modal" onPointerDown={(e) => e.stopPropagation()}>
            <h2>Load design</h2>
            <div className="bm-saved-list">
              {savedDesigns.length === 0 && <p className="bm-empty">No saved designs yet.</p>}
              {savedDesigns.map((d) => (
                <div key={d.key} className="bm-saved-item" onClick={() => loadDesign(d.key)}>
                  <span>{d.name}</span>
                  <Trash2 size={14} color="#dc2626" onClick={(e) => deleteDesign(d.key, e)} />
                </div>
              ))}
            </div>
            <div className="bm-modal-actions">
              <button className="bm-btn" onClick={() => setShowLoadDialog(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- crop dialog ---------- */}
      {cropState && cropLayer && (
        <div className="bm-modal-backdrop no-print" onPointerDown={() => setCropState(null)}>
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
                src={cropLayer.originalSrc || cropLayer.src}
                alt=""
                draggable={false}
                style={{ width: cropState.previewW, height: cropState.previewH, display: "block", opacity: 0.35 }}
              />
              <div
                onPointerDown={onCropRectPointerDown}
                style={{
                  position: "absolute",
                  left: cropState.rect.x,
                  top: cropState.rect.y,
                  width: cropState.rect.w,
                  height: cropState.rect.h,
                  border: "2px solid #3d63dd",
                  cursor: "move",
                  backgroundImage: `url(${cropLayer.originalSrc || cropLayer.src})`,
                  backgroundSize: `${cropState.previewW}px ${cropState.previewH}px`,
                  backgroundPosition: `-${cropState.rect.x}px -${cropState.rect.y}px`,
                }}
              >
                <div
                  onPointerDown={onCropHandlePointerDown}
                  className="resize-handle"
                  style={{ right: -6, bottom: -6, cursor: "nwse-resize" }}
                />
              </div>
            </div>
            <div className="bm-modal-actions" style={{ justifyContent: "space-between" }}>
              <button className="bm-btn" onClick={resetCropRect}>
                <RotateCcw size={14} /> Reset
              </button>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="bm-btn" onClick={() => setCropState(null)}>Cancel</button>
                <button className="bm-btn primary" onClick={applyCrop}>Apply crop</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
