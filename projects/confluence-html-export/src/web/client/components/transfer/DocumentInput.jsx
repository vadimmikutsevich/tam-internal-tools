export function DocumentInput({ form, patch }) {
  const lines = form.documents
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const unique = new Set(lines).size;
  return (
    <>
      <div className="section-heading">
        <span className="step-number">01</span>
        <h2>Документы</h2>
        <span className="optional">Confluence</span>
      </div>
      <label htmlFor="documents" className="field-label">
        Ссылки или ID страниц
      </label>
      <textarea
        id="documents"
        spellCheck="false"
        value={form.documents}
        onChange={(event) => patch({ documents: event.target.value })}
        placeholder={"https://company.atlassian.net/wiki/spaces/…/pages/12345\n67890"}
        aria-describedby="documents-help"
      />
      <div className="field-footer" id="documents-help">
        <span>По одному документу на строку</span>
        <span>
          {unique
            ? `${unique} строк${lines.length !== unique ? " · повторы уберём" : ""}`
            : "Ссылки или числовые ID"}
        </span>
      </div>
    </>
  );
}
