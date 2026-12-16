import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { shift } from "../../dates.mjs";
import { slackPrompt, parseThreads, rovoPrompt } from "../../slack.mjs";
import { unique, channelBreakdown, detailItems } from "../../report.mjs";
import "./style.css";

const metrics = {
  created: ["Создано", "Тикеты, созданные сотрудником"],
  assigned: ["В работе", "Открыты и назначены хотя бы часть периода"],
  resolved: ["Решено", "Автор перевода в Resolved"],
  slack: ["Обсуждения", "Треды и одиночные сообщения в Slack"],
};
const paths = {
  created: "M5 3h10l4 4v14H5zM9 13h6m-3-3v6",
  assigned: "M3 8h18v12H3zM8 8V4h8v4M3 13h18m-9 0v2",
  resolved: "M21 12a9 9 0 1 1-4-7M9 11l3 3 9-10",
  slack: "M4 4h16v13H9l-5 4zM8 9h8m-8 4h4",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  copy: "M8 8h12v13H8zM15 5V3H4v13h1",
  close: "M6 6l12 12M6 18 18 6",
  link: "M6 18 18 6M8 6h10v10",
  spark: "M10 4c1 7 2 8 8 9-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-9M19 2v6m-3-3h6",
  refresh: "M20 10a8 8 0 1 0 0 5M20 4v6h-6",
};
function icon(name) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
const dateLabel = (date) =>
  new Date(date + "T12:00Z").toLocaleDateString("ru", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const dateRange = (r) => dateLabel(r.from) + " — " + dateLabel(r.to) + ", " + r.to.slice(0, 4);
const typeLabel = { internal: "Внутренний", brand: "Бренд", b2b: "B2B" };
async function api(path, body) {
  const response = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
function ActivityChart({ report }) {
  const { range, rows } = report;
  if (!rows.some((r) => r.created))
    return <div className="empty">Нет данных Jira за этот период.</div>;
  const days = (Date.parse(range.to) - Date.parse(range.from)) / 86400000 + 1;
  const step = Math.ceil(days / 18);
  const series = Array.from({ length: Math.ceil(days / step) }, (_, i) => ({
    date: shift(range.from, i * step),
    created: 0,
    resolved: 0,
  }));
  for (const key of ["created", "resolved"])
    for (const item of unique(rows, key)) {
      const bucket = Math.floor((Date.parse(item.date) - Date.parse(range.from)) / 86400000 / step);
      series[bucket][key]++;
    }
  const cap = Math.max(2, ...series.flatMap((d) => [d.created, d.resolved]));
  return (
    <>
      <div className="legend">
        <span>Создано</span>
        <span>Решено</span>
      </div>
      <div className="bars">
        {series.map(({ date, created, resolved }, i) => {
          const end = shift(date, step - 1);
          const label =
            dateLabel(date) +
            (step > 1 ? " — " + dateLabel(end > range.to ? range.to : end) : "") +
            " · создано " +
            created +
            ", решено " +
            resolved;
          return (
            <div className="bar" key={date} title={label} aria-label={label}>
              <i style={{ height: (created * 100) / cap + "%" }} />
              <i style={{ height: (resolved * 100) / cap + "%" }} />
              {(series.length <= 8 || i % Math.ceil(series.length / 7) === 0) && (
                <small>
                  {date.slice(8)}.{date.slice(5, 7)}
                </small>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
function SlackChannels({ report, open }) {
  const { config, slackImport } = report;
  const channels = channelBreakdown(report);
  const max = Math.max(1, ...channels.map((c) => c.total ?? 0));
  function show(channel, i) {
    open(slackImport ? { key: "slack", i, channel } : "slack");
  }
  function cell(channel, count, i) {
    if (count === null) return "—";
    const label = config.people[i]?.email ?? "Вся команда";
    return (
      <button
        className="num"
        aria-label={label + " · #" + channel + " · " + count}
        onClick={() => show(channel, i)}
      >
        {count}
      </button>
    );
  }
  return (
    <section className="panel team channels">
      <div className="heading">
        <h2>Каналы Slack</h2>
        <button className="plain push" onClick={() => open("slack")}>
          {icon("slack")} Slackbot
        </button>
      </div>
      {!channels.length ? (
        <p className="note">Каналы не заданы в YAML.</p>
      ) : (
        <div className="scroll">
          <table aria-label="Обсуждения по каналам и сотрудникам">
            <thead>
              <tr>
                <th scope="col">Канал</th>
                {config.people.map(({ email }) => (
                  <th scope="col" key={email}>
                    {email}
                  </th>
                ))}
                <th scope="col">Всего без повторов</th>
              </tr>
            </thead>
            <tbody>
              {channels.map(({ name, type, counts, total }) => (
                <tr key={name}>
                  <th scope="row">
                    <button className="channel" onClick={() => show(name)}>
                      <span>#{name}</span>
                      <small>{typeLabel[type]}</small>
                    </button>
                  </th>
                  {counts.map((count, i) => (
                    <td key={config.people[i].email}>{cell(name, count, i)}</td>
                  ))}
                  <td>
                    <div className="channel-total">
                      <i aria-hidden="true">
                        <b style={{ width: ((total ?? 0) * 100) / max + "%" }} />
                      </i>
                      {cell(name, total)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {slackImport ? (
        <div className="foot" role="status">
          <small>
            {slackImport.partial ? "Неполная выдача. Прочерк означает, что данных нет. " : ""}
            Принято строк — {slackImport.accepted}. Уникальных обсуждений —{" "}
            {unique(report.rows, "slack").length}.
          </small>
          {slackImport.skipped.length > 0 && (
            <details>
              <summary>Пропущено строк — {slackImport.skipped.length}</summary>
              {slackImport.skipped.map(({ line, reason }) => (
                <div key={line}>
                  Строка {line}. {reason}
                </div>
              ))}
            </details>
          )}
        </div>
      ) : (
        <small className="foot">Вставь ответ Slackbot, чтобы увидеть обсуждения.</small>
      )}
    </section>
  );
}

function Dashboard({ report, open }) {
  const { config, rows, range } = report;
  const partial = report.slackImport?.partial;
  const detail = (key, i, channel) => open({ key, i, channel });
  return (
    <>
      <div className="subhead">
        <b>{dateRange(range)}</b>
        <span>·</span> {config.timezone}
        <button
          className="plain push"
          onClick={() => open("rovo")}
          disabled={!rows.some((r) => r.created)}
        >
          {icon("spark")} Запрос для Rovo
        </button>
      </div>
      {report.warning && (
        <div className="warning">{report.warning} Slackbot доступен отдельно.</div>
      )}
      <div className="cards">
        {Object.entries(metrics).map(([key, [name, desc]]) => {
          const items = unique(rows, key);
          const unavailable = !items && key !== "slack";
          return (
            <button
              className={"card " + key}
              key={key}
              disabled={unavailable}
              onClick={() => (items ? detail(key) : open("slack"))}
            >
              <div>
                <span className="symbol">{icon(key)}</span>
                {name}
                {!unavailable && <span className="push">{icon("link")}</span>}
              </div>
              <strong>{items?.length ?? "—"}</strong>
              <small>
                {items
                  ? key === "slack"
                    ? partial
                      ? "Неполная выдача Slackbot"
                      : "По ответу Slackbot"
                    : desc
                  : key === "slack"
                    ? "Добавить ответ Slackbot"
                    : "Данные Jira недоступны"}
              </small>
            </button>
          );
        })}
      </div>
      <section className="panel team">
        <div className="heading">
          <h2>Команда</h2>
          <span className="pill">{config.people.length}</span>
          <small className="push">Нажми на число для детализации</small>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Сотрудник</th>
                {Object.entries(metrics).map(([k, [name]]) => (
                  <th key={k}>{name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {config.people.map(({ email }, i) => (
                <tr key={email}>
                  <td>
                    <div className="person">
                      <span className="avatar">
                        {email
                          .split("@")[0]
                          .split(/[._-]+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((n) => n[0])
                          .join("")
                          .toUpperCase()}
                      </span>
                      <div>
                        {email}
                        {rows[i].jiraName && (
                          <small title="Jira скрыла email. Показан единственный результат поиска по полному адресу.">
                            {rows[i].jiraName}
                          </small>
                        )}
                      </div>
                    </div>
                  </td>
                  {Object.entries(metrics).map(([key, [title]]) => (
                    <td key={key}>
                      {rows[i][key] ? (
                        <button
                          className="num"
                          aria-label={email + " · " + title}
                          onClick={() => detail(key, i)}
                        >
                          {rows[i][key].length}
                        </button>
                      ) : (
                        "—"
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small className="note">
          В итогах команды каждый тикет и тред учитывается один раз внутри показателя.
        </small>
      </section>
      <SlackChannels report={report} open={open} />
      <div className="charts">
        <section className="panel">
          <div className="heading">
            <h2>Динамика Jira</h2>
            <a
              className="plain push"
              href={
                "https://gambchamp.atlassian.net/jira/servicedesk/projects/" +
                config.project +
                "/boards/" +
                config.boardId
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              {config.project} · {config.boardId} {icon("link")}
            </a>
          </div>
          <ActivityChart report={report} />
        </section>
      </div>
    </>
  );
}

function CopyBox({ value }) {
  const [message, set] = useState("");
  const ref = useRef();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      set("Скопировано");
    } catch {
      ref.current.select();
      set("Нажми ⌘C или Ctrl+C");
    }
  }
  return (
    <>
      <textarea ref={ref} aria-label="Запрос" rows="7" readOnly value={value} />
      <button className="action" onClick={copy}>
        {icon("copy")} {message || "Скопировать запрос"}
      </button>
    </>
  );
}
function Slack({ report, apply }) {
  const [input, setInput] = useState(""),
    [error, setError] = useState("");
  function submit() {
    try {
      apply(parseThreads(input, report));
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <>
      <p>
        Скопируй запрос в Slackbot. Проверь участников и каналы перед отправкой. Вставь ответ сюда,
        чтобы увидеть найденные обсуждения.
      </p>
      <CopyBox value={slackPrompt(report)} />
      <h3>Ответ Slackbot</h3>
      <textarea
        aria-label="Ответ Slackbot"
        rows="5"
        value={input}
        placeholder="YYYY-MM-DD | email | #канал | ссылка на тред"
        onChange={(e) => setInput(e.target.value)}
      />
      <small>
        Повторы объединяются по ссылке на тред. Пропущенные строки появятся под списком каналов.
        Ответ обрабатывается только в браузере. Новый отчёт сбросит импорт.
      </small>
      {error && <p role="alert">{error}</p>}
      <button className="action" onClick={submit}>
        Применить ответ {icon("arrow")}
      </button>
    </>
  );
}
function Modal({ value, report, close, apply }) {
  const dialog = useRef();
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  const { key, i, channel } = value;
  const detail = typeof value === "object";
  const title = detail
    ? metrics[key][0]
    : { rovo: "Группировка в Rovo", slack: "Обсуждения Slack" }[value];
  const items = detail ? detailItems(report.rows, value) : [];
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="inside">
        <div className="heading">
          <h2>{title}</h2>
          <button aria-label="Закрыть" className="plain push" onClick={close}>
            {icon("close")}
          </button>
        </div>
        <div className="caption">
          {dateRange(report.range)} · {report.config.people[i]?.email ?? "Вся команда"}
          {channel && " · #" + channel}
        </div>
        {value === "slack" && <Slack report={report} apply={apply} />}
        {value === "rovo" && (
          <>
            <p>
              Проверь список ключей и заголовков перед вставкой в Rovo Chat. Утилита ничего не
              отправляет автоматически.
            </p>
            <CopyBox value={rovoPrompt(report)} />
          </>
        )}
        {detail && (
          <>
            <p>
              {metrics[key][1]} · {items.length}
            </p>
            {key === "assigned" && (
              <small>Дата первого дня назначения в активном статусе внутри периода.</small>
            )}
            {!items.length && <p>За этот период записей нет.</p>}
            {items.map((item) => {
              const href =
                key === "slack"
                  ? item.url
                  : "https://gambchamp.atlassian.net/browse/" + encodeURIComponent(item.key);
              return (
                <a
                  className="record"
                  key={item.key}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <small>{dateLabel(item.date)}</small>
                  <div>
                    <b>{item.channel ? "#" + item.channel : item.key}</b>
                    {item.summary && <span>{item.summary}</span>}
                  </div>
                  {href && icon("link")}
                </a>
              );
            })}
          </>
        )}
      </div>
    </dialog>
  );
}

function App() {
  const [range, setRange] = useState({ from: "", to: "" }),
    [today, setToday] = useState("");
  const [report, setReport] = useState(null),
    [modal, open] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true);
  async function generate() {
    setBusy(true);
    setError("");
    setReport(null);
    try {
      setReport(await api("report", range));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function init() {
    try {
      const c = await api("config");
      const r = { from: shift(c.today, -13), to: c.today };
      setToday(c.today);
      setRange(r);
      setBusy(false);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  useEffect(() => {
    init();
  }, []);
  const change = (r) => {
    setRange(r);
    setError("");
  };
  function apply({ threads, ...slackImport }) {
    setReport({
      ...report,
      slackImport,
      rows: report.rows.map((r, i) => ({
        ...r,
        slack: slackImport.partial && !threads[i].length ? undefined : threads[i],
      })),
    });
    open(null);
  }
  const pending = report && (report.range.from !== range.from || report.range.to !== range.to);
  return (
    <>
      <header>
        <div className="wrap">
          <span className="logo">
            <i />
            <i />
            <i />
          </span>
          <b>TAM</b>
          <span className="sep">/</span>Activity
        </div>
      </header>
      <main className="wrap">
        <h1>Активность команды</h1>
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            if (!today) init();
            else generate();
          }}
        >
          <fieldset disabled={busy}>
            {[7, 14, 30].map((n) => (
              <button
                type="button"
                key={n}
                className={
                  today && range.from === shift(today, 1 - n) && range.to === today ? "active" : ""
                }
                onClick={() => change({ from: shift(today, 1 - n), to: today })}
              >
                {n} дней
              </button>
            ))}
          </fieldset>
          <div className="dates">
            {["from", "to"].map((key, i) => (
              <React.Fragment key={key}>
                {i === 1 && "—"}
                <input
                  type="date"
                  required={!!today}
                  aria-label={i ? "Конец периода" : "Начало периода"}
                  max={today}
                  value={range[key]}
                  disabled={busy}
                  onChange={(e) => change({ ...range, [key]: e.target.value })}
                />
              </React.Fragment>
            ))}
          </div>
          <button disabled={busy} className="action">
            {icon("refresh")} {busy ? "Собираю…" : today ? "Собрать" : "Повторить"}
          </button>
        </form>
        {error && (
          <div className="warning" role="alert">
            {error}
          </div>
        )}
        {busy && <p role="status">Собираю отчёт…</p>}
        {!busy && !report && !error && (
          <p>Выбери даты и нажми «Собрать», чтобы запросить данные Jira.</p>
        )}
        {pending && (
          <div className="warning">Даты изменены. Нажми «Собрать», чтобы обновить отчёт.</div>
        )}
        {report && <Dashboard report={report} open={open} />}
      </main>
      {modal && <Modal value={modal} report={report} close={() => open(null)} apply={apply} />}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
