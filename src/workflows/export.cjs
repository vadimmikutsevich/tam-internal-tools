const { events } = require("./events.cjs");
const { fetchAndPreparePage, finalizePageWithWarnings } = require("./prepare-page.cjs");
const { savePage } = require("../output/html-writer.cjs");
const { checkpoint } = require("./cancellation.cjs");

async function collectPages({
  config,
  confluence,
  roots,
  signal,
  onEvent = () => {},
  log = console.log,
}) {
  const { pageId, pageUrl } = config;
  const exported = [];
  const visited = new Set();
  const seeds = roots || [{ id: String(pageId), pageUrl }];
  const rootIds = new Set(seeds.map((root) => root.id));
  const queue = seeds.map((root) => ({ id: root.id, depth: 0, sourcePageUrl: root.pageUrl }));
  const discovered = new Set(rootIds);
  onEvent({ type: events.PHASE, phase: "export", total: null });

  while (queue.length) {
    checkpoint(signal);
    const item = queue.shift();
    if (!item) break;
    const { id, depth, sourcePageUrl } = item;
    if (visited.has(id)) continue;
    visited.add(id);

    log(`[info] Экспорт страницы ${id}, глубина ${depth}`);
    onEvent({ type: events.PAGE_STARTED, id, phase: "export", discovered: discovered.size });
    let page;
    try {
      page = await fetchAndPreparePage({ id, sourcePageUrl }, { config, confluence });
    } catch (e) {
      if (rootIds.has(id)) throw e;
      onEvent({ type: events.PAGE_FAILED, id, phase: "export" });
      log(`[warn] Пропуск страницы ${id}: ${e.message || e}`, "warning");
      continue;
    }
    exported.push(page);
    onEvent({ type: events.PAGE_LOADED, id, title: page.title, loaded: exported.length });

    if (!config.recursive || depth >= (config.maxDepth || 1)) continue;
    for (const linkedId of page.linkedIds) {
      if (discovered.has(linkedId)) continue;
      discovered.add(linkedId);
      queue.push({ id: linkedId, depth: depth + 1, sourcePageUrl: null });
    }
  }
  return exported;
}

function collectRequiredAnchors(exported, log) {
  const requiredAnchorsByPageId = new Map();
  for (const page of exported) {
    for (const anchor of page.linkedAnchors || []) {
      if (!requiredAnchorsByPageId.has(anchor.pageId)) {
        requiredAnchorsByPageId.set(anchor.pageId, new Set());
      }
      requiredAnchorsByPageId.get(anchor.pageId).add(anchor.fragment);
    }
  }

  const exportedIds = new Set(exported.map((page) => page.id));
  for (const [targetPageId, fragments] of requiredAnchorsByPageId) {
    if (exportedIds.has(targetPageId)) continue;
    for (const fragment of fragments) {
      log(`[warn] Страница ${targetPageId} с якорем #${fragment} не выгружена`, "warning");
    }
  }

  return requiredAnchorsByPageId;
}

// Сначала собираем все ссылки, включая обратные, затем удаляем лишние ID.
async function exportPages(context) {
  const { config, signal, log = console.log, onEvent = () => {} } = context;
  const exported = await collectPages(context);
  const requiredAnchorsByPageId = collectRequiredAnchors(exported, log);
  return exported.map((page) => {
    const requiredAnchors = requiredAnchorsByPageId.get(page.id) || new Set();
    checkpoint(signal);
    const finalized = finalizePageWithWarnings(page, config, requiredAnchors, log);

    const outPath = savePage(finalized, config);
    log(`[info] HTML сохранён в ${outPath}`);
    onEvent({ type: events.PAGE_SAVED, id: page.id, title: page.title, file: outPath });
    return finalized;
  });
}

module.exports = { exportPages };
