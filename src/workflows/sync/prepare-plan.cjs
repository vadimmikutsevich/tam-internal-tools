const { resolveSource, resolveTarget, applyMapping } = require("../../mapping/resolve-pages.cjs");
const { checkpoint } = require("../cancellation.cjs");

// Меняем карту в памяти. Решение о сохранении принимает вызывающий код.
async function prepareSyncPlan(
  exported,
  { config, confluence, bookstack, signal },
  log = console.log,
) {
  const registry = config.pageMap;
  registry.assertBases(confluence.base, bookstack.base);
  const sources = new Map(
    exported.map((page) => [String(page.id), { ...page, title: page.sourceTitle || page.title }]),
  );
  const wanted = new Set(sources.keys());
  for (const page of exported) for (const id of page.linkedIds || []) wanted.add(String(id));
  const targets = new Map();
  for (const id of wanted) {
    checkpoint(signal);
    let source = sources.get(id);
    let entry = registry.findById(id);
    if (!source) {
      try {
        source = await confluence.getFullById(id);
      } catch (error) {
        if (entry)
          throw new Error(
            `Confluence ${id}: не удалось проверить настроенную цель ссылки (${error.message.split("\n")[0]})`,
            { cause: error },
          );
        log(`[warn] Не удалось прочитать ненастроенную Confluence-страницу ${id}`, "warning");
        continue;
      }
      sources.set(id, source);
    }
    entry ||= registry.findLegacy(source.title);
    if (!entry) continue;
    // Переходим от названия к ID только после однозначного совпадения по API.
    if (!entry.confluence_id) await resolveSource(entry, confluence, id);
    const target = await resolveTarget(entry, bookstack);
    applyMapping(entry, source, target);
    registry.validate();
    targets.set(id, { entry, page: target, url: bookstack.permalink(target.id) });
  }
  registry.setBases(confluence.base, bookstack.base);
  registry.render(); // Проверяем возможность обновить YAML до записи в BookStack.
  return { registry, sources, targets };
}

module.exports = { prepareSyncPlan };
