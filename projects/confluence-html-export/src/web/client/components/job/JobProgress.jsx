import { modes } from "../../modes.js";
const statusNames = {
  running: "Выполняется",
  stopping: "Останавливается",
  stopped: "Остановлено",
  completed: "Готово",
  partial: "Завершено с замечаниями",
  failed: "Ошибка",
  interrupted: "Состояние недоступно",
};
const phaseNames = {
  export: "Загрузка документов",
  sync: "Обновление BookStack",
  import: "Создание страниц",
};

export function JobProgress({ job, active, connection }) {
  const modeTitle = modes.find((mode) => mode.id === job.mode)?.title;
  const jobTitle = active ? phaseNames[job.phase] : statusNames[job.status];
  const percent = job?.total
    ? Math.min(100, Math.round(((job.completed + job.skipped) / job.total) * 100))
    : null;
  return (
    <>
      <div className="panel-title">
        <span className="eyebrow">ХОД ПЕРЕНОСА</span>
        <span className={`pill ${job.status === "failed" ? "error-pill" : ""}`}>
          {statusNames[job.status]}
        </span>
      </div>
      <div className="job-heading">
        <div>
          <span className="help">{modeTitle}</span>
          <h2>{jobTitle}</h2>
        </div>
        <span className="percentage">{percent === null ? "…" : `${percent}%`}</span>
      </div>
      <div
        className={`progress-track ${percent === null && active ? "indeterminate" : ""}`}
        role="progressbar"
        aria-label={phaseNames[job.phase]}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow={percent ?? undefined}
      >
        <div style={{ width: percent === null ? (active ? "35%" : "0%") : `${percent}%` }} />
      </div>
      <div className="progress-caption" aria-live="polite">
        <span>
          {job.phase === "export" && active
            ? `Загружено ${job.loaded} · найдено не менее ${job.discovered || job.loaded}`
            : `Обработано ${job.completed + job.skipped}${job.total === null ? "" : ` из ${job.total}`}`}
        </span>
        {connection === "reconnecting" && (
          <span className="warning-text">Восстанавливаем связь…</span>
        )}
      </div>
      {active && job.current && (
        <div className="current-document">
          <span className="document-symbol">▤</span>
          <div>
            <strong>{job.current.title}</strong>
            <small>
              {job.images?.total
                ? `Изображения: ${job.images.completed} из ${job.images.total}`
                : `Confluence ID: ${job.current.id}`}
            </small>
          </div>
          <span className="spinner" />
        </div>
      )}
      <div className="stats">
        <div>
          <strong>{job.completed}</strong>
          <span>Готово</span>
        </div>
        <div>
          <strong>{job.skipped}</strong>
          <span>Пропущено</span>
        </div>
        <div>
          <strong className={job.failed ? "error-text" : ""}>{job.failed}</strong>
          <span>Ошибок страниц</span>
        </div>
      </div>
      {job.imageFailures > 0 && (
        <p className="inline-error">
          Не удалось перенести изображений: {job.imageFailures}. Подробности в журнале.
        </p>
      )}
    </>
  );
}
