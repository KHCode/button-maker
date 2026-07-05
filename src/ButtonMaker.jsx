import { useEffect, useRef, useState } from "react";
import "./ButtonMaker.css";

import { DEFAULT_DIAMETER, SAFE_INSET, FONT_OPTIONS } from "./constants";
import { uid } from "./utils";
import { getLayerBox } from "./lib/layerGeometry";
import { computePrintLayout } from "./lib/printLayout";
import { ensurePdfLibs, buildPrintPdf } from "./lib/pdfExport";

import { useLayerHistory } from "./hooks/useLayerHistory";
import { useLayerDrag } from "./hooks/useLayerDrag";
import { useImageCrop } from "./hooks/useImageCrop";
import { useDesignStorage } from "./hooks/useDesignStorage";

import Toolbar from "./components/Toolbar";
import DownloadBanner from "./components/DownloadBanner";
import Canvas from "./components/Canvas";
import InspectorPanel from "./components/InspectorPanel";
import NewDesignDialog from "./components/modals/NewDesignDialog";
import SaveDesignDialog from "./components/modals/SaveDesignDialog";
import LoadDesignDialog from "./components/modals/LoadDesignDialog";
import CropDialog from "./components/modals/CropDialog";

export default function ButtonMaker() {
  const diameter = DEFAULT_DIAMETER;

  const {
    layers, setLayersRaw, pastStack, futureStack,
    pushHistorySnapshot, commit, undo: undoHistory, redo: redoHistory, resetLayers,
  } = useLayerHistory([]);

  const [selectedId, setSelectedId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]); // shift-click multi-select, for distribute actions
  const [editingTextId, setEditingTextId] = useState(null);
  const [zoom, setZoom] = useState(2.5);

  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const textEditPushed = useRef(false);
  const layerNodes = useRef({});

  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [showLoadDialog, setShowLoadDialog] = useState(false);
  const [showNewConfirm, setShowNewConfirm] = useState(false);
  const [saveNameInput, setSaveNameInput] = useState("");

  const selected = layers.find((l) => l.id === selectedId) || null;
  const nextZ = () => layers.reduce((m, l) => Math.max(m, l.zIndex), 0) + 1;

  const deselectAll = () => {
    setSelectedId(null);
    setSelectedIds([]);
    setEditingTextId(null);
  };

  const undo = () => { undoHistory(); deselectAll(); };
  const redo = () => { redoHistory(); deselectAll(); };

  const storage = useDesignStorage({
    diameter,
    layers,
    onLoadLayers: (newLayers) => {
      resetLayers(newLayers);
      deselectAll();
    },
  });

  // ---------- layer helpers ----------
  const updateLayerDirect = (id, patch) =>
    setLayersRaw((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const updateLayer = (id, patch) =>
    commit((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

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

  // ---------- drag / resize ----------
  const { snapGuides, onLayerPointerDown, onResizePointerDown } = useLayerDrag({
    layers,
    diameter,
    canvasRef,
    layerNodes,
    selectedIds,
    setSelectedId,
    setSelectedIds,
    editingTextId,
    setEditingTextId,
    pushHistorySnapshot,
    updateLayerDirect,
    setLayersRaw,
  });

  const registerLayerRef = (id) => (el) => {
    if (el) layerNodes.current[id] = el;
  };

  const handleStartEditText = (layer) => {
    textEditPushed.current = false;
    setEditingTextId(layer.id);
    setSelectedId(layer.id);
    setSelectedIds([layer.id]);
  };

  const handleTextChange = (id, content) => {
    if (!textEditPushed.current) {
      pushHistorySnapshot();
      textEditPushed.current = true;
    }
    updateLayerDirect(id, { content });
  };

  const handleTextBlur = () => setEditingTextId(null);

  // ---------- new / start over ----------
  const startNewDesign = () => {
    resetLayers([]);
    deselectAll();
    storage.setCurrentDesignName(null);
    setShowNewConfirm(false);
    storage.flash("Started a new design");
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
  const crop = useImageCrop({ layers, commit });
  const cropLayer = crop.cropState ? layers.find((l) => l.id === crop.cropState.layerId) : null;

  // ---------- save / load dialogs ----------
  const handleSaveClick = () => {
    if (storage.currentDesignName) {
      storage.saveDesign(storage.currentDesignName);
    } else {
      setSaveNameInput("");
      setShowSaveDialog(true);
    }
  };

  const handleSaveAsClick = () => {
    setSaveNameInput(storage.currentDesignName || "");
    setShowSaveDialog(true);
  };

  const handleSaveDialogSave = async (name) => {
    if (!name.trim()) return;
    await storage.saveDesign(name);
    setShowSaveDialog(false);
    setSaveNameInput("");
  };

  const handleLoadDesign = async (key) => {
    await storage.loadDesign(key);
    setShowLoadDialog(false);
  };

  // ---------- print / PDF export ----------
  const printLayout = computePrintLayout(diameter);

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

  const dismissPdfReady = () => {
    if (pdfReady) URL.revokeObjectURL(pdfReady.url);
    setPdfReady(null);
  };

  const doPrint = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    if (pdfReady) {
      URL.revokeObjectURL(pdfReady.url);
      setPdfReady(null);
    }
    storage.flash(`Preparing ${printLayout.totalCopies} ${printLayout.totalCopies === 1 ? "copy" : "copies"} as a PDF…`);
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

      const { blob, filename } = await buildPrintPdf({
        layers,
        layerNodes: layerNodes.current,
        diameter,
        printLayout,
      });

      if (zoom !== originalZoom) setZoom(originalZoom);

      const url = URL.createObjectURL(blob);

      // Try an automatic download first — this works when the browser still
      // considers the click "fresh" enough. If it's silently dropped (the
      // common failure mode after async work), the visible link in the
      // download banner is a guaranteed fallback since clicking it is its
      // own fresh user gesture.
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      setPdfReady({ url, filename });
      storage.flash("PDF ready — see the download link below if it didn't start automatically.");
    } catch (err) {
      storage.flash("PDF export failed — try again.");
    } finally {
      setIsPrinting(false);
    }
  };

  // ---------- UI ----------
  return (
    <div className="bm-app">
      <Toolbar
        currentDesignName={storage.currentDesignName}
        onNew={handleNewClick}
        onAddText={addTextLayer}
        onAddImage={openImagePicker}
        fileInputRef={fileInputRef}
        onImageUpload={handleImageUpload}
        onUndo={undo}
        canUndo={pastStack.length > 0}
        onRedo={redo}
        canRedo={futureStack.length > 0}
        onSave={handleSaveClick}
        onSaveAs={handleSaveAsClick}
        onLoad={() => {
          storage.refreshSavedList();
          setShowLoadDialog(true);
        }}
        statusMsg={storage.statusMsg}
        onPrint={doPrint}
        isPrinting={isPrinting}
      />

      <DownloadBanner pdfReady={pdfReady} onDismiss={dismissPdfReady} />

      <div className="bm-main">
        <Canvas
          canvasRef={canvasRef}
          registerLayerRef={registerLayerRef}
          diameter={diameter}
          zoom={zoom}
          setZoom={setZoom}
          layers={layers}
          selectedIds={selectedIds}
          editingTextId={editingTextId}
          snapGuides={snapGuides}
          onDeselectAll={deselectAll}
          onLayerPointerDown={onLayerPointerDown}
          onResizePointerDown={onResizePointerDown}
          onStartEditText={handleStartEditText}
          onTextChange={handleTextChange}
          onTextBlur={handleTextBlur}
        />

        <InspectorPanel
          selectedIds={selectedIds}
          selected={selected}
          diameter={diameter}
          onDistributeHorizontal={distributeHorizontal}
          onDistributeVertical={distributeVertical}
          onDeleteSelected={deleteSelectedLayers}
          onUpdateLayer={updateLayer}
          onOpenCrop={crop.openCrop}
          onBringForward={bringForward}
          onDuplicateLayer={duplicateLayer}
          onDeleteLayer={deleteLayer}
        />
      </div>

      <NewDesignDialog
        open={showNewConfirm}
        currentDesignName={storage.currentDesignName}
        onCancel={() => setShowNewConfirm(false)}
        onConfirm={startNewDesign}
      />

      <SaveDesignDialog
        open={showSaveDialog}
        name={saveNameInput}
        onNameChange={setSaveNameInput}
        onCancel={() => setShowSaveDialog(false)}
        onSave={handleSaveDialogSave}
      />

      <LoadDesignDialog
        open={showLoadDialog}
        savedDesigns={storage.savedDesigns}
        onLoad={handleLoadDesign}
        onDelete={storage.deleteDesign}
        onClose={() => setShowLoadDialog(false)}
      />

      <CropDialog
        cropState={crop.cropState}
        layer={cropLayer}
        onRectPointerDown={crop.onCropRectPointerDown}
        onHandlePointerDown={crop.onCropHandlePointerDown}
        onReset={crop.resetCropRect}
        onCancel={crop.closeCrop}
        onApply={crop.applyCrop}
      />
    </div>
  );
}
