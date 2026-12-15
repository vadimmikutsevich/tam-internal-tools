import { useState } from "react";
import { useDestinations } from "../../hooks/useDestinations.js";
import { AdvancedOptions } from "./AdvancedOptions.jsx";
import { DestinationFields } from "./DestinationFields.jsx";
import { DocumentInput } from "./DocumentInput.jsx";
import { ModeSelector } from "./ModeSelector.jsx";

export function TransferForm({ form, onChange, disabled, settings }) {
  const destinationState = useDestinations(form.mode === "import" && settings?.bookstackReady);
  const [newBook, setNewBook] = useState(false);
  const patch = (changes) => onChange({ ...form, ...changes });
  return (
    <fieldset disabled={disabled} className="form-fields">
      <DocumentInput form={form} patch={patch} />
      <ModeSelector form={form} patch={patch} />
      {form.mode === "import" && (
        <DestinationFields
          form={form}
          patch={patch}
          {...destinationState}
          disabled={disabled}
          newBook={newBook}
          setNewBook={setNewBook}
        />
      )}
      <div className="options-block">
        <label className="check-row">
          <input
            type="checkbox"
            checked={form.recursive}
            disabled={form.mode === "import" || disabled}
            onChange={(event) => patch({ recursive: event.target.checked })}
          />
          <span>
            <strong>Загрузить связанные документы</strong>
            <small>
              {form.mode === "import"
                ? "Доступно для HTML и синхронизации"
                : "Перейти по ссылкам внутри исходных страниц"}
            </small>
          </span>
        </label>
        {form.recursive && (
          <label className="depth-row">
            Глубина переходов
            <input
              type="number"
              min="0"
              value={form.maxDepth}
              onChange={(event) =>
                patch({ maxDepth: event.target.value === "" ? "" : Number(event.target.value) })
              }
            />
            <span className="help">0 — как 1, по правилам CLI</span>
          </label>
        )}
      </div>

      <AdvancedOptions form={form} patch={patch} />
    </fieldset>
  );
}
