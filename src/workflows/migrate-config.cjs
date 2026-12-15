const { resolveSource, resolveTarget, applyMapping } = require("../mapping/resolve-pages.cjs");
const { checkpoint } = require("./cancellation.cjs");

function findConflicts(entries, candidates) {
  const conflicts = new Set();
  for (const field of ["confluence_id", "bookstack_id"]) {
    const byId = new Map();
    for (const entry of entries) {
      const resolved = candidates.get(entry);
      const id = resolved
        ? field === "confluence_id"
          ? resolved.source.id
          : resolved.target.id
        : entry[field];
      if (!id) continue;
      const group = byId.get(String(id)) || [];
      group.push(entry);
      byId.set(String(id), group);
    }
    for (const group of byId.values())
      if (group.length > 1) for (const entry of group) conflicts.add(entry);
  }
  return conflicts;
}

async function migrateConfig({ config, confluence, bookstack, signal }, log = console.log) {
  const registry = config.pageMap;
  const release = registry.acquireRunLock();
  try {
    registry.assertBases(confluence.base, bookstack.base);
    const unresolved = [];
    const candidates = new Map();
    for (const entry of registry.entries) {
      checkpoint(signal);
      try {
        const source = await resolveSource(entry, confluence);
        const target = await resolveTarget(entry, bookstack);
        candidates.set(entry, { source, target });
      } catch (error) {
        if (error.name === "AbortError") throw error;
        unresolved.push({ name: entry.name, reason: error.message.split("\n")[0] });
        log(`[unresolved] ${entry.name}: ${error.message.split("\n")[0]}`);
      }
    }
    const conflicts = findConflicts(registry.entries, candidates);
    let migrated = 0;
    for (const [entry, { source, target }] of candidates) {
      if (conflicts.has(entry)) {
        const reason = "Несколько записей указывают на один ID; уточните соответствия вручную";
        unresolved.push({ name: entry.name, reason });
        log(`[unresolved] ${entry.name}: ${reason}`);
        continue;
      }
      applyMapping(entry, source, target);
      migrated++;
      log(`[map] ${source.id} → ${target.id}: ${source.title}`);
    }
    registry.setBases(confluence.base, bookstack.base);
    checkpoint(signal);
    if (config.dryRun) registry.render();
    else registry.save();
    log(
      `[map] ${config.dryRun ? "Проверено" : "Сохранено"}: ${migrated}, требуют проверки: ${unresolved.length}`,
    );
    return { migrated, unresolved };
  } finally {
    release();
  }
}

module.exports = { migrateConfig };
