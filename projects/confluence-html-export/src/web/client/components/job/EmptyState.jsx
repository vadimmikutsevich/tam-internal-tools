export function EmptyState() {
  return (
    <aside className="panel monitor empty-monitor">
      <div className="panel-title">
        <span className="eyebrow">ХОД ПЕРЕНОСА</span>
        <span className="pill neutral">Ожидание</span>
      </div>
      <div className="empty-visual" aria-hidden="true">
        <div className="paper back">
          <i />
          <i />
          <i />
        </div>
        <div className="paper front">
          <i />
          <i />
          <i />
          <span>↗</span>
        </div>
      </div>
      <h2>Всё готово к переезду</h2>
      <p>
        Добавьте документы и проверьте параметры.
        <br />
        Здесь появятся прогресс, журнал и результат.
      </p>
      <div className="empty-steps">
        <span>
          <b>1</b> Добавьте ссылки
        </span>
        <span>
          <b>2</b> Проверьте доступ
        </span>
        <span>
          <b>3</b> Запустите перенос
        </span>
      </div>
      <div className="local-note">
        <span className="status-dot" />
        Задача выполняется локально. Вкладку можно обновлять.
      </div>
    </aside>
  );
}
