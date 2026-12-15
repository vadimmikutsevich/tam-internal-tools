import { useEffect, useRef, useState } from "react";

export function JobLog({ logs }) {
  const [follow, setFollow] = useState(true);
  const logBox = useRef(null);
  useEffect(() => {
    if (follow && logBox.current) logBox.current.scrollTop = logBox.current.scrollHeight;
  }, [logs, follow]);
  return (
    <>
      <div className="log-heading">
        <h3>Журнал</h3>
        <label>
          <input
            type="checkbox"
            checked={follow}
            onChange={(event) => setFollow(event.target.checked)}
          />
          Автопрокрутка
        </label>
      </div>
      <div className="log-box" ref={logBox} tabIndex="0" aria-label="Журнал выполнения">
        {logs.length ? (
          logs.map((entry, index) => (
            <div className="log-line" key={`${index}-${entry.time}`}>
              <time>{new Date(entry.time).toLocaleTimeString("ru-RU")}</time>
              <span className={["warning", "error"].includes(entry.level) ? "log-warning" : ""}>
                {entry.message}
              </span>
            </div>
          ))
        ) : (
          <span className="log-placeholder">Подготавливаем задачу…</span>
        )}
      </div>
    </>
  );
}
