import { useRef, useState } from "react";
import { SNAP_THRESHOLD } from "../constants";
import { getLayerBox } from "../lib/layerGeometry";

// Pointer-drag handling for moving and resizing layers on the canvas,
// including center-snap guides and the two-layer "mirror" drag (dragging one
// of exactly two selected layers moves the other the opposite way, so they
// stay symmetric around their shared midpoint).
export function useLayerDrag({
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
}) {
  const dragState = useRef(null);
  const [snapGuides, setSnapGuides] = useState({ x: false, y: false });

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
        const node = layerNodes.current[ds.id];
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

  return { snapGuides, onLayerPointerDown, onResizePointerDown };
}
