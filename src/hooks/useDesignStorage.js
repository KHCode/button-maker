import { useEffect, useState } from "react";

// Save/load/delete of named designs via the `window.storage` API (backed by
// localStorage in the browser — see storageShim.js), plus the transient
// status message shown in the toolbar.
export function useDesignStorage({ diameter, layers, onLoadLayers }) {
  const [savedDesigns, setSavedDesigns] = useState([]);
  const [currentDesignName, setCurrentDesignName] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");

  const flash = (msg) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), 2500);
  };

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
  };

  const loadDesign = async (key) => {
    try {
      const res = await window.storage.get(key, false);
      if (res) {
        const data = JSON.parse(res.value);
        onLoadLayers(data.layers || []);
        const name = key.replace(/^design:/, "");
        setCurrentDesignName(name);
        flash(`Loaded "${name}"`);
      }
    } catch (err) {
      flash("Couldn't load that design.");
    }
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

  return {
    savedDesigns,
    currentDesignName,
    setCurrentDesignName,
    statusMsg,
    flash,
    refreshSavedList,
    saveDesign,
    loadDesign,
    deleteDesign,
  };
}
