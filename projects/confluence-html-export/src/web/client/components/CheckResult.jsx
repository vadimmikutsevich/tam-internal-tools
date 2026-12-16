export function CheckResult({ checked, validCheck }) {
  return (
    <div className={`check-result ${validCheck ? "" : "expired"}`} aria-live="polite">
      <strong>
        {validCheck
          ? `✓ Проверено документов: ${checked.documents.length}`
          : "Проверка устарела — выполните её снова"}
      </strong>
      <ul>
        {checked.documents.map((document) => (
          <li key={document.id}>{document.title || document.id}</li>
        ))}
      </ul>
      <p className="help">
        {checked.confluenceBase}
        {checked.mode !== "export" && ` → ${checked.bookstackBase}`}
      </p>
      {checked.warnings.map((warning, index) => (
        <p className="check-warning" key={index}>
          {warning}
        </p>
      ))}
    </div>
  );
}
