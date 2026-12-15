const { exportPages } = require("./export.cjs");
const { syncPages } = require("./sync/sync-pages.cjs");
const { importPage } = require("./import-page.cjs");
const { migrateConfig } = require("./migrate-config.cjs");
const { checkpoint } = require("./cancellation.cjs");
const { events } = require("./events.cjs");

async function importRoots(context) {
  const { config, roots = [{ id: config.pageId, pageUrl: config.pageUrl }] } = context;
  context.onEvent?.({ type: events.PHASE, phase: "import", total: roots.length });
  for (const root of roots) {
    await importPage({ ...context, config: { ...config, pageId: root.id, pageUrl: root.pageUrl } });
  }
}

async function runWorkflow(context) {
  const { config, log } = context;
  switch (config.mode) {
    case "migrate":
      return migrateConfig(context, log);
    case "import":
      await importRoots(context);
      return {};
    case "export":
    case "sync": {
      const pages = await exportPages(context);
      checkpoint(context.signal);
      if (config.mode === "sync") await syncPages(pages, context, log);
      return { exported: pages.length };
    }
    default:
      throw new Error(`Неизвестный режим: ${config.mode}`);
  }
}

module.exports = { runWorkflow };
