import { useEffect, useState } from "react";
import { api, isActive } from "../api.js";

import { useJobStream } from "./useJobStream.js";
import defaults from "../../../config/transfer-defaults.json";
const initialForm = { documents: "", mode: "export", ...defaults };
export function useTransfer() {
  const [form, setForm] = useState(initialForm);
  const [settings, setSettings] = useState(null);
  const [checked, setChecked] = useState(null);
  const [job, setJob] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(Date.now());
  const active = isActive(job);
  const validCheck = checked && checked.expires > now;
  const credentialsReady =
    settings?.confluenceReady && (form.mode === "export" || settings?.bookstackReady);

  async function initialize() {
    setError("");
    try {
      const [config, current] = await Promise.all([api("/settings"), api("/jobs/current")]);
      setSettings(config);
      setJob(current);
      setReady(true);
    } catch (error) {
      setError(error.message || "Локальный сервер недоступен");
    }
  }
  useEffect(() => {
    initialize();
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const connection = useJobStream({ job, active, setJob, setChecked, setError });
  const changeForm = (next) => {
    setForm(next);
    setChecked(null);
    setError("");
  };
  async function check() {
    setBusy("check");
    setError("");
    setChecked(null);
    try {
      const input = { ...form };
      if (input.mode !== "import") {
        delete input.bookId;
        delete input.chapterId;
        delete input.bookName;
      }
      setChecked(await api("/check", input));
      setNow(Date.now());
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy("");
    }
  }

  async function start() {
    setBusy("start");
    setError("");
    try {
      setJob(await api("/jobs", { checkId: checked.id }));
      setChecked(null);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy("");
    }
  }

  async function stop() {
    setBusy("stop");
    setError("");
    try {
      setJob(await api(`/jobs/${job.id}/stop`, {}));
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy("");
    }
  }

  return {
    form,
    settings,
    checked,
    job,
    busy,
    error,
    ready,
    connection,
    active,
    validCheck,
    credentialsReady,
    initialize,
    changeForm,
    check,
    start,
    stop,
  };
}
