const { randomUUID } = require("node:crypto");
const path = require("node:path");
const { EventEmitter } = require("node:events");

const { prepareInput } = require("../config.cjs");
const { checkLifetimeMs, checkLimit, jobLimit } = require("../limits.cjs");
const { preflight } = require("./preflight.cjs");
const { applyJobEvent, appendLog, createJob } = require("./job-state.cjs");
const { runJob } = require("./job-runner.cjs");

class JobManager {
  constructor(env, prepareContext = prepareInput) {
    this.env = env;
    this.prepareContext = prepareContext;
    this.checks = new Map();
    this.jobs = new Map();
    this.events = new EventEmitter();
    this.events.setMaxListeners(100);
    this.active = null;
    this.checking = false;
  }

  sanitize(value) {
    let text = String(value);
    // Тело ответа API может содержать HTML и секреты. В журнал уходит первая строка.
    text = text.split("\n")[0];
    for (const name of [
      "CONFLUENCE_TOKEN",
      "BOOKSTACK_TOKEN_SECRET",
      "BOOKSTACK_TOKEN_ID",
      "CONFLUENCE_USER",
    ]) {
      const secret = this.env[name];
      if (secret) text = text.split(secret).join("[скрыто]");
    }
    return text.slice(0, 1000);
  }

  async check(input) {
    if (this.active || this.checking)
      throw Object.assign(new Error("Дождитесь завершения текущей операции"), { statusCode: 409 });
    this.checking = true;
    try {
      for (const [id, value] of this.checks) if (Date.now() > value.expires) this.checks.delete(id);
      if (this.checks.size >= checkLimit) this.checks.delete(this.checks.keys().next().value);
      const context = this.prepareContext(input, this.env);

      const { documents, warnings } = await preflight(input, context);
      const id = randomUUID();
      const expires = Date.now() + checkLifetimeMs;
      // При запуске создаём клиентов заново и повторно загружаем HTML.
      this.checks.set(id, { input: { ...input }, expires });
      return {
        id,
        expires,
        documents,
        warnings,
        mode: input.mode,
        confluenceBase: context.config.confluenceBase,
        bookstackBase: context.config.bookstackBase,
      };
    } finally {
      this.checking = false;
    }
  }

  start(checkId) {
    if (this.active || this.checking)
      throw Object.assign(new Error("Уже выполняется задача"), { statusCode: 409 });
    const checked = this.checks.get(checkId);
    if (!checked || Date.now() > checked.expires)
      throw new Error("Проверка устарела. Проверьте параметры ещё раз.");
    const context = this.prepareContext(checked.input, this.env);
    this.checks.delete(checkId);
    const id = randomUUID();

    const job = createJob(id, context.config.mode);
    while (this.jobs.size >= jobLimit) this.jobs.delete(this.jobs.keys().next().value);
    this.jobs.set(id, job);
    this.active = id;

    job.promise = runJob(job, context, {
      log: (message, level) => this.log(job, message, level),
      onEvent: (event) => {
        applyJobEvent(job, event);
        this.publish(job);
      },
    }).finally(() => {
      this.active = null;
      this.publish(job);
    });
    return this.snapshot(job);
  }

  snapshot(job) {
    if (!job) return null;
    const { controller, promise, files, ...state } = job;
    return {
      ...state,
      files: files.map((file, index) => ({
        name: path.basename(file),
        url: `/api/jobs/${job.id}/files/${index}`,
      })),
    };
  }

  publish(job) {
    this.events.emit(job.id, this.snapshot(job));
  }

  log(job, message, level) {
    appendLog(job, this.sanitize(message), level);
    this.publish(job);
  }

  stop(id) {
    const job = this.jobs.get(id);
    if (!job) throw Object.assign(new Error("Задача не найдена"), { statusCode: 404 });
    if (this.active === id && !job.controller.signal.aborted) {
      job.controller.abort();
      job.status = "stopping";
      this.log(job, "Останавливаемся после текущей страницы. Уже сохранённые изменения останутся.");
    }
    return this.snapshot(job);
  }
}

module.exports = { JobManager };
