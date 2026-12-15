const { events } = require("../../../workflows/events.cjs");
const { logLimit } = require("../limits.cjs");

function createJob(id, mode) {
  return {
    id,
    mode,
    status: "running",
    phase: "export",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    loaded: 0,
    completed: 0,
    skipped: 0,
    failed: 0,
    imageFailures: 0,
    total: null,
    current: null,
    images: null,
    logs: [],
    results: [],
    files: [],
    controller: new AbortController(),
  };
}

function appendLog(job, message, level = "info") {
  job.logs.push({ time: new Date().toISOString(), message, level });
  if (job.logs.length > logLimit) job.logs.shift();
}

function applyJobEvent(job, event) {
  switch (event.type) {
    case events.PHASE:
      job.phase = event.phase;
      job.total = event.total;
      job.current = null;
      job.images = null;
      break;
    case events.PAGE_STARTED:
      job.current = { id: event.id, title: event.title || `Документ ${event.id}` };
      job.discovered = event.discovered ?? job.discovered;
      job.images = null;
      break;
    case events.PAGE_LOADED:
      job.loaded = event.loaded;
      break;
    case events.IMAGES:
      job.images = { total: event.total, completed: event.completed };
      break;
    case events.IMAGES_FINISHED:
      job.imageFailures += event.failed;
      break;
    case events.PAGE_SAVED:
      job.files.push(event.file);
      break;
    case events.PAGE_CREATED:
      appendLog(
        job,
        `Создана страница BookStack #${event.bookstackId}. Выполняется перенос изображений.`,
      );
      break;
    case events.PAGE_COMPLETED:
      job.completed += 1;
      job.results.push({ id: event.id, title: event.title, url: event.url, status: "completed" });
      break;
    case events.PAGE_FAILED:
    case events.PAGE_SKIPPED: {
      const status = event.type === events.PAGE_FAILED ? "failed" : "skipped";
      job[status]++;
      job.results.push({
        id: event.id,
        title: event.title || event.id,
        status,
        reason: event.reason,
      });
      break;
    }
  }
}

module.exports = { applyJobEvent, appendLog, createJob };
