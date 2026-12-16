import { modes } from "../../modes.js";

export function ModeSelector({ form, patch }) {
  return (
    <>
      <div className="section-heading separated">
        <span className="step-number">02</span>
        <h2>Способ переноса</h2>
      </div>
      <div className="mode-options" role="radiogroup" aria-label="Способ переноса">
        {modes.map((mode) => (
          <label className={`mode-option ${form.mode === mode.id ? "selected" : ""}`} key={mode.id}>
            <input
              type="radio"
              name="mode"
              value={mode.id}
              checked={form.mode === mode.id}
              onChange={() =>
                patch({ mode: mode.id, recursive: mode.id === "import" ? false : form.recursive })
              }
            />
            <span>{mode.title}</span>
          </label>
        ))}
      </div>
      <p className="help mode-hint">{modes.find((mode) => mode.id === form.mode).hint}</p>
    </>
  );
}
