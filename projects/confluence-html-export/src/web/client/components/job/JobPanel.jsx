import { isActive } from "../../api.js";
import { EmptyState } from "./EmptyState.jsx";
import { JobProgress } from "./JobProgress.jsx";
import { JobLog } from "./JobLog.jsx";
import { JobResults } from "./JobResults.jsx";

export function JobPanel({ job, connection, stop, stopping }) {
  if (!job) return <EmptyState />;
  const active = isActive(job);
  return (
    <aside className="panel monitor">
      <JobProgress job={job} active={active} connection={connection} />
      <JobLog logs={job.logs} />
      {active ? (
        <div className="stop-row">
          <button
            className="secondary-button"
            onClick={stop}
            disabled={stopping || job.status === "stopping"}
          >
            {job.status === "stopping" ? "Завершаем текущую страницу…" : "Остановить"}
          </button>
          <p className="help">Уже сохранённые изменения останутся.</p>
        </div>
      ) : (
        <JobResults job={job} />
      )}
    </aside>
  );
}
