const path = require("node:path");
const { runWorkflow } = require("../../../workflows/run.cjs");

function finalStatus(job) {
  if (job.controller.signal.aborted) return "stopped";
  return job.failed || job.skipped || job.imageFailures ? "partial" : "completed";
}

async function runJob(job, context, { log, onEvent }) {
  try {
    const outDir = path.join(context.config.outDir, job.id);
    await new Promise((resolve) => setImmediate(resolve));
    const result = await runWorkflow({
      ...context,
      config: { ...context.config, outDir },
      signal: job.controller.signal,
      log,
      onEvent,
    });
    if (job.mode === "export") {
      job.completed = result.exported;
      job.total = result.exported;
    }
    job.status = finalStatus(job);
    log(job.status === "stopped" ? "Остановка выполнена." : "Обработка завершена.");
  } catch (error) {
    if (error.name === "AbortError") job.status = "stopped";
    else {
      job.status = "failed";
      job.failed += 1;
    }

    log(error.message, job.status === "failed" ? "error" : "info");
  } finally {
    job.finishedAt = new Date().toISOString();
  }
}

module.exports = { runJob };
