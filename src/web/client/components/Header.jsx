export function Header() {
  return (
    <header className="topbar">
      <a className="brand" href="/" aria-label="Перенос документации">
        <span className="brand-mark">↗</span>
        <span>
          docs<span className="brand-light"> / transfer</span>
        </span>
      </a>
      <span className="local-badge">
        <span className="status-dot" />
        Локальный инструмент
      </span>
    </header>
  );
}
