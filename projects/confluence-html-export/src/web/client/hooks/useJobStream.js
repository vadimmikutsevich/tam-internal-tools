import { useEffect, useState } from "react";
import { api } from "../api.js";

export function useJobStream({ job, active, setJob, setChecked, setError }) {
  const [connection, setConnection] = useState("connected");
  useEffect(() => {
    if (!job?.id || !active) return;
    let disposed = false;
    const stream = new EventSource(`/api/jobs/${job.id}/events`);
    stream.onopen = () => setConnection("connected");
    stream.onmessage = (event) => {
      setJob(JSON.parse(event.data));
      setConnection("connected");
    };
    stream.onerror = async () => {
      setConnection("reconnecting");
      try {
        const snapshot = await api(`/jobs/${job.id}`);
        if (!disposed) setJob(snapshot);
      } catch (error) {
        if (!disposed && error.status === 404) {
          stream.close();
          setJob((previous) => ({ ...previous, status: "interrupted" }));
          setChecked(null);
          setError(
            "Сервер был перезапущен. Проверьте документы в BookStack перед новым переносом.",
          );
        }
      }
    };
    return () => {
      disposed = true;
      stream.close();
    };
  }, [job?.id, active]);

  return connection;
}
