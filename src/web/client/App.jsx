import { useTransfer } from "./hooks/useTransfer.js";
import { Header } from "./components/Header.jsx";
import { ConnectionStatus } from "./components/ConnectionStatus.jsx";
import { CheckResult } from "./components/CheckResult.jsx";
import { TransferForm } from "./components/transfer/TransferForm.jsx";
import { JobPanel } from "./components/job/JobPanel.jsx";

export function App() {
  const {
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
  } = useTransfer();
  const disabled = !ready || active || Boolean(busy);
  return (
    <div className="app-shell">
      <Header />
      <main>
        <div className="hero">
          <div>
            <div className="eyebrow">
              CONFLUENCE <span>→</span> BOOKSTACK
            </div>
            <h1>Документы, на новом месте.</h1>
            <p>Перенесите знания команды — со ссылками, якорями и изображениями.</p>
          </div>
          <div className="hero-index">
            01 <span>/ ПЕРЕНОС</span>
          </div>
        </div>
        <ConnectionStatus settings={settings} />
        <div className="workspace">
          <section className="panel form-panel">
            <TransferForm
              form={form}
              onChange={changeForm}
              disabled={disabled}
              settings={settings}
            />
            {!credentialsReady && ready && (
              <div className="notice">
                Для этого режима заполните{" "}
                {settings?.confluenceReady
                  ? "токены BookStack"
                  : "CONFLUENCE_USER и CONFLUENCE_TOKEN"}{" "}
                в файле <code>.env</code> и перезапустите сервер. Секреты остаются на сервере.
              </div>
            )}

            {checked && <CheckResult checked={checked} validCheck={validCheck} />}
            {error && (
              <div className="error-box" role="alert">
                {error}
                {!ready && (
                  <button className="text-button" onClick={initialize}>
                    Подключиться снова
                  </button>
                )}
              </div>
            )}
            <div className="form-actions">
              <button
                className={validCheck ? "secondary-button" : "primary-button"}
                disabled={disabled || !form.documents.trim() || !credentialsReady}
                onClick={check}
              >
                {busy === "check" ? (
                  <>
                    <span className="spinner" />
                    Проверяем доступ…
                  </>
                ) : (
                  "Проверить документы"
                )}
              </button>
              {validCheck && (
                <button
                  className="primary-button"
                  onClick={start}
                  disabled={active || Boolean(busy)}
                >
                  {busy === "start" ? "Запускаем…" : "Запустить перенос"}
                  <span>↗</span>
                </button>
              )}
            </div>
            <p className="action-note">
              {active
                ? "Параметры заблокированы на время выполнения задачи."
                : validCheck && form.mode !== "export"
                  ? "Запуск внесёт изменения в BookStack. Очистка галереи работает как в CLI."
                  : "Проверка документов не изменяет BookStack."}
            </p>
          </section>
          <JobPanel job={job} connection={connection} stop={stop} stopping={busy === "stop"} />
        </div>
        <footer>
          <span>Сначала знания. Потом расстояния.</span>
          <span>
            Confluence → BookStack <span className="footer-dot">·</span> Работает на вашем
            компьютере
          </span>
        </footer>
      </main>
    </div>
  );
}
