export function ConnectionStatus({ settings }) {
  return (
    <div className="connections">
      <div>
        <span className={`status-dot ${settings?.confluenceReady ? "" : "missing"}`} />
        <strong>Confluence</strong>
        <span>{settings?.confluenceBase || "Адрес из ссылки документа"}</span>
      </div>
      <div>
        <span className={`status-dot ${settings?.bookstackReady ? "" : "missing"}`} />
        <strong>BookStack</strong>
        <span>{settings?.bookstackBase || "Не настроен"}</span>
      </div>
      <span className="connection-caption">
        Настройки из .env · доступ проверяется перед запуском
      </span>
    </div>
  );
}
