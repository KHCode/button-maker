import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { FONT_OPTIONS } from "../constants";

// Native <select>/<option> font-family styling is ignored by many browser/OS
// combinations (especially for the closed control and Chromium's native
// popup), so we render our own dropdown to guarantee each entry previews in
// its actual font.
export default function FontPicker({ value, onChange }) {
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
