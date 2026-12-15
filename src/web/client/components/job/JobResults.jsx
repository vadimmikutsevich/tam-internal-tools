function ResultLink({ result }) {
  const safeUrl = result.url && /^https?:\/\//i.test(result.url) ? result.url : null;
  const statuses = {
    completed: ["success-text", "✓"],
    failed: ["error-text", "!"],
    skipped: ["muted", "—"],
  };
  const [color, symbol] = statuses[result.status];
  return (
    <div className="result-row">
      <span className={color}>{symbol}</span>
      <div>
        {safeUrl ? (
          <a href={safeUrl} target="_blank" rel="noreferrer">
            {result.title} ↗
          </a>
        ) : (
          <span>{result.title}</span>
        )}
        {result.reason && <small>{result.reason}</small>}
      </div>
    </div>
  );
}

export function JobResults({ job }) {
  return (
    <div className="result-section">
      {job.status === "failed" && (
        <p className="inline-error">
          Часть изменений могла сохраниться. Проверьте журнал перед повторным запуском.
        </p>
      )}
      {job.files.length > 0 && (
        <details open={job.mode === "export"}>
          <summary>HTML-файлы · {job.files.length}</summary>
          <div className="result-list">
            {job.files.map((file) => (
              <a className="file-link" key={file.url} href={file.url} download>
                ↓ <span>{file.name}</span>
              </a>
            ))}
          </div>
        </details>
      )}
      {job.results.length > 0 && (
        <details open>
          <summary>Документы · {job.results.length}</summary>
          <div className="result-list">
            {job.results.map((result, index) => (
              <ResultLink key={`${result.id}-${index}`} result={result} />
            ))}
          </div>
        </details>
      )}
      <p className="help finished-time">
        {job.finishedAt
          ? `Завершено ${new Date(job.finishedAt).toLocaleTimeString("ru-RU")}`
          : "Состояние задачи потеряно после перезапуска сервера"}
      </p>
    </div>
  );
}
