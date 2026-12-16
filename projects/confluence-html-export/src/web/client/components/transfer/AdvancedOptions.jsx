export function AdvancedOptions({ form, patch }) {
  return (
    <details className="advanced">
      <summary>Дополнительные параметры</summary>
      <div className="two-columns">
        <label className="stack-label">
          Параллельных загрузок
          <input
            type="number"
            min="1"
            value={form.concurrency}
            onChange={(event) =>
              patch({ concurrency: event.target.value === "" ? "" : Number(event.target.value) })
            }
          />
        </label>
        <label className="stack-label">
          Лимит изображения, МБ (0 — без лимита)
          <input
            type="number"
            min="0"
            value={form.maxBytesMb}
            onChange={(event) =>
              patch({ maxBytesMb: event.target.value === "" ? "" : Number(event.target.value) })
            }
          />
        </label>
      </div>
      <label className="check-row compact">
        <input
          type="checkbox"
          checked={form.keepIds}
          onChange={(event) => patch({ keepIds: event.target.checked })}
        />
        Сохранять все HTML ID
      </label>
      <label className="check-row compact">
        <input
          type="checkbox"
          checked={form.fullHtml}
          onChange={(event) => patch({ fullHtml: event.target.checked })}
        />
        Полный HTML вместо фрагмента
      </label>
    </details>
  );
}
