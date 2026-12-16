import Fastify from "fastify";
import staticFiles from "@fastify/static";
import { resolve } from "node:path";
import { root, loadSettings, ReportError, check } from "./config.mjs";
import { calendar, validDate, shift } from "./dates.mjs";
import { getJiraReport } from "./jira.mjs";

export function createApp(settings = loadSettings, fetchReport = getJiraReport) {
  const app = Fastify();
  app.addHook("onRequest", async (req, reply) => {
    reply
      .header("Cache-Control", "no-store")
      .header("X-Frame-Options", "DENY")
      .header(
        "Content-Security-Policy",
        "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      );
    if (
      !["127.0.0.1", "localhost"].includes(req.hostname) ||
      (req.headers.origin && req.headers.origin !== "http://" + req.host)
    )
      return reply.code(403).send({ error: "Только локальный доступ." });
  });
  app.setErrorHandler((e, req, reply) => {
    const known = e instanceof ReportError;
    reply.code(known ? 400 : 500).send({
      error: known
        ? e.message
        : "Ошибка обработки отчёта. Проверь конфигурацию и доступность Jira.",
    });
  });
  app.get("/api/config", async () => {
    const { config } = settings();
    return { ...config, today: calendar(config.timezone)(Date.now()) };
  });
  app.post("/api/report", async (req) => {
    const s = settings();
    const { config } = s;
    const { from, to } = req.body ?? {};
    check(
      validDate(from) && validDate(to) && from <= to && to <= calendar(config.timezone)(Date.now()),
      "Проверь даты. Конец периода должен быть не позже сегодняшнего дня.",
    );
    check(from >= shift(to, -365), "За один раз можно выбрать до 366 дней.");
    const range = { from, to };
    let rows = config.people.map(() => ({})),
      warning;
    if (!config.ready) warning = "Для Jira замени примеры email сотрудников в YAML и заполни .env.";
    else
      try {
        ({ rows, warning } = await fetchReport(s, range));
      } catch (e) {
        warning =
          e instanceof ReportError
            ? e.message
            : "Не удалось получить данные Jira. Проверь сеть и доступ к проекту.";
      }
    return { config, range, rows, warning };
  });
  app.register(staticFiles, {
    root: resolve(root, "dist"),
    cacheControl: false,
    etag: false,
    lastModified: false,
  });
  return app;
}
if (process.argv[1] === resolve(root, "src/server.mjs")) {
  const address = await createApp().listen({
    port: Number(process.env.ACTIVITY_PORT || 3100),
    host: "127.0.0.1",
  });
  console.log("TAM Activity  " + address);
}
