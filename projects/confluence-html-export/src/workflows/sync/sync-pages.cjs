const { events } = require("../events.cjs");
const { checkpoint } = require("../cancellation.cjs");
const { prepareSyncPlan } = require("./prepare-plan.cjs");
const { savedAnchorMap } = require("../../html/stable-anchors.cjs");
const { syncPage } = require("./sync-page.cjs");

function prepareTargetAnchors(exported, targets) {
  const exportedById = new Map(exported.map((page) => [String(page.id), page]));
  for (const [id, target] of targets) {
    target.anchors = exportedById.get(id)?.anchors || savedAnchorMap(target.page);
  }
}

async function runSync(exported, context) {
  const { config, signal, onEvent, log } = context;
  onEvent({ type: events.PHASE, phase: "sync", total: exported.length });
  const plan = await prepareSyncPlan(exported, context, log);
  prepareTargetAnchors(exported, plan.targets);
  if (config.dryRun) {
    log(
      `[dry-run] План проверен: ${plan.targets.size} соответствий; BookStack и конфиг не изменены`,
    );
    return plan;
  }

  // Закрепляем ID до первого изменения BookStack, чтобы можно было продолжить после сбоя.
  checkpoint(signal);
  plan.registry.save();
  let updated = 0;
  for (const page of exported) {
    checkpoint(signal);
    onEvent({ type: events.PAGE_STARTED, phase: "sync", id: page.id, title: page.title });
    log(`[sync] --- Обработка: "${page.title}" (id=${page.id}) ---`);
    if (await syncPage(page, plan, context)) updated++;
  }
  log(`[sync] Итого: обновлено ${updated}, пропущено ${exported.length - updated}`);
}

async function syncPages(exported, context, log = context.log ?? console.log) {
  const release = context.config.pageMap.acquireRunLock();
  try {
    return await runSync(exported, { ...context, log, onEvent: context.onEvent ?? (() => {}) });
  } finally {
    release();
  }
}

module.exports = { syncPages };
