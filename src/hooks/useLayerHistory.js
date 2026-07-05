import { useState } from "react";
import { MAX_HISTORY } from "../constants";

// Owns the layer list plus undo/redo stacks. `commit` is how callers make an
// undoable change; `setLayersRaw` bypasses history for continuous updates
// (e.g. every pointermove of a drag) where only the *start* of the gesture
// should be undoable — callers push one history snapshot manually before the
// first raw update of a gesture.
export function useLayerHistory(initialLayers = []) {
  const [layers, setLayersRaw] = useState(initialLayers);
  const [pastStack, setPastStack] = useState([]);
  const [futureStack, setFutureStack] = useState([]);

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
  };

  const redo = () => {
    if (futureStack.length === 0) return;
    const nextState = futureStack[futureStack.length - 1];
    setPastStack((p) => [...p, layers]);
    setFutureStack((f) => f.slice(0, -1));
    setLayersRaw(nextState);
  };

  const resetLayers = (newLayers) => {
    setLayersRaw(newLayers);
    setPastStack([]);
    setFutureStack([]);
  };

  return {
    layers,
    setLayersRaw,
    pastStack,
    futureStack,
    pushHistorySnapshot,
    commit,
    undo,
    redo,
    resetLayers,
  };
}
