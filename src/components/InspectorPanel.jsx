import { DEFAULT_DIAMETER, FINISHED_DIAMETER } from "../constants";
import MultiSelectInspector from "./MultiSelectInspector";
import TextInspector from "./TextInspector";
import ImageInspector from "./ImageInspector";
import LayerActions from "./LayerActions";

export default function InspectorPanel({
  selectedIds,
  selected,
  diameter,
  onDistributeHorizontal,
  onDistributeVertical,
  onDeleteSelected,
  onUpdateLayer,
  onOpenCrop,
  onBringForward,
  onDuplicateLayer,
  onDeleteLayer,
}) {
  return (
    <div className="bm-panel no-print">
      {selectedIds.length >= 2 && (
        <MultiSelectInspector
          count={selectedIds.length}
          onDistributeHorizontal={onDistributeHorizontal}
          onDistributeVertical={onDistributeVertical}
          onDeleteSelected={onDeleteSelected}
        />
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
        <TextInspector
          layer={selected}
          diameter={diameter}
          onUpdate={(patch) => onUpdateLayer(selected.id, patch)}
        />
      )}

      {selectedIds.length <= 1 && selected && selected.type === "image" && (
        <ImageInspector
          layer={selected}
          diameter={diameter}
          onUpdate={(patch) => onUpdateLayer(selected.id, patch)}
          onOpenCrop={() => onOpenCrop(selected)}
        />
      )}

      {selectedIds.length <= 1 && selected && (
        <LayerActions
          onBringForward={() => onBringForward(selected.id)}
          onDuplicate={() => onDuplicateLayer(selected.id)}
          onDelete={() => onDeleteLayer(selected.id)}
        />
      )}
    </div>
  );
}
