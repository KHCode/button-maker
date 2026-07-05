import { Lock, Unlock, Crop, Plus, Minus } from "lucide-react";
import { clamp } from "../utils";

export default function ImageInspector({ layer, diameter, onUpdate, onOpenCrop }) {
  return (
    <>
      <h3>Image</h3>
      <div className="bm-field">
        <label>Width (in)</label>
        <div className="bm-stepper">
          <button onClick={() => {
            const w = clamp(+(layer.width - 0.1).toFixed(2), 0.2, diameter);
            const h = layer.lockAspect ? +(w / layer.naturalAspect).toFixed(2) : layer.height;
            onUpdate({ width: w, height: h });
          }}><Minus size={13} /></button>
          <span>{layer.width.toFixed(2)}</span>
          <button onClick={() => {
            const w = clamp(+(layer.width + 0.1).toFixed(2), 0.2, diameter);
            const h = layer.lockAspect ? +(w / layer.naturalAspect).toFixed(2) : layer.height;
            onUpdate({ width: w, height: h });
          }}><Plus size={13} /></button>
        </div>
      </div>
      <div className="bm-field">
        <label>Height (in)</label>
        <div className="bm-stepper">
          <button onClick={() => {
            const h = clamp(+(layer.height - 0.1).toFixed(2), 0.2, diameter);
            const w = layer.lockAspect ? +(h * layer.naturalAspect).toFixed(2) : layer.width;
            onUpdate({ height: h, width: w });
          }}><Minus size={13} /></button>
          <span>{layer.height.toFixed(2)}</span>
          <button onClick={() => {
            const h = clamp(+(layer.height + 0.1).toFixed(2), 0.2, diameter);
            const w = layer.lockAspect ? +(h * layer.naturalAspect).toFixed(2) : layer.width;
            onUpdate({ height: h, width: w });
          }}><Plus size={13} /></button>
        </div>
      </div>
      <div className="bm-field">
        <label>Aspect ratio</label>
        <div
          className={`bm-toggle ${layer.lockAspect ? "active" : ""}`}
          style={{ width: 44 }}
          onClick={() => onUpdate({ lockAspect: !layer.lockAspect })}
        >
          {layer.lockAspect ? <Lock size={15} /> : <Unlock size={15} />}
        </div>
      </div>
      <div className="bm-field">
        <button className="bm-btn" style={{ width: "100%", justifyContent: "center" }} onClick={onOpenCrop}>
          <Crop size={14} /> Crop image
        </button>
      </div>
    </>
  );
}
