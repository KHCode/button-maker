import { Bold, Italic, AlignLeft, AlignCenter, AlignRight, Plus, Minus } from "lucide-react";
import { clamp } from "../utils";
import FontPicker from "./FontPicker";

export default function TextInspector({ layer, diameter, onUpdate }) {
  return (
    <>
      <h3>Text</h3>
      <div className="bm-field">
        <label>Font</label>
        <FontPicker value={layer.fontFamily} onChange={(v) => onUpdate({ fontFamily: v })} />
      </div>

      <div className="bm-field">
        <label>Size (pt)</label>
        <div className="bm-stepper">
          <button onClick={() => onUpdate({ fontSizePt: clamp(layer.fontSizePt - 1, 6, 96) })}>
            <Minus size={13} />
          </button>
          <span>{layer.fontSizePt}</span>
          <button onClick={() => onUpdate({ fontSizePt: clamp(layer.fontSizePt + 1, 6, 96) })}>
            <Plus size={13} />
          </button>
        </div>
      </div>

      <div className="bm-field">
        <label>Line spacing</label>
        <div className="bm-stepper">
          <button onClick={() => onUpdate({ lineHeight: clamp(+((layer.lineHeight || 1.2) - 0.1).toFixed(2), 0.8, 3) })}>
            <Minus size={13} />
          </button>
          <span>{(layer.lineHeight || 1.2).toFixed(2)}</span>
          <button onClick={() => onUpdate({ lineHeight: clamp(+((layer.lineHeight || 1.2) + 0.1).toFixed(2), 0.8, 3) })}>
            <Plus size={13} />
          </button>
        </div>
      </div>

      <div className="bm-field">
        <label>Style</label>
        <div className="bm-toggle-group">
          <div
            className={`bm-toggle ${layer.fontWeight === 700 ? "active" : ""}`}
            onClick={() => onUpdate({ fontWeight: layer.fontWeight === 700 ? 400 : 700 })}
          >
            <Bold size={15} />
          </div>
          <div
            className={`bm-toggle ${layer.fontStyle === "italic" ? "active" : ""}`}
            onClick={() => onUpdate({ fontStyle: layer.fontStyle === "italic" ? "normal" : "italic" })}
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
              className={`bm-toggle ${layer.align === v ? "active" : ""}`}
              onClick={() => onUpdate({ align: v })}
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
          value={layer.color}
          onChange={(e) => onUpdate({ color: e.target.value })}
        />
      </div>

      <div className="bm-field">
        <label>Box width (in)</label>
        <div className="bm-stepper">
          <button onClick={() => onUpdate({ width: clamp(+(layer.width - 0.1).toFixed(2), 0.3, diameter) })}>
            <Minus size={13} />
          </button>
          <span>{layer.width.toFixed(2)}</span>
          <button onClick={() => onUpdate({ width: clamp(+(layer.width + 0.1).toFixed(2), 0.3, diameter) })}>
            <Plus size={13} />
          </button>
        </div>
      </div>
    </>
  );
}
