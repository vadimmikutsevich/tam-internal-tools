async function resolveSource(entry, confluence, expectedId) {
  let id = entry.confluence_id;
  if (!id) {
    const matches = await confluence.findPagesByTitle(entry.name);
    if (matches.length !== 1)
      throw new Error(
        `«${entry.name}»: найдено ${matches.length} страниц Confluence; укажите confluence_id вручную`,
      );
    id = matches[0].id;
  }
  if (expectedId && String(id) !== String(expectedId))
    throw new Error(`«${entry.name}»: Confluence ID не совпадает с выгружаемым документом`);
  const page = await confluence.getFullById(id);
  if (String(page.id) !== String(id) || !page.title)
    throw new Error(`Некорректный ответ Confluence для ${id}`);
  return page;
}

async function resolveTarget(entry, bookstack) {
  if (entry.link) {
    const parsed = bookstack.validatePageUrl(entry.link);
    if (parsed.id && entry.bookstack_id && Number(parsed.id) !== Number(entry.bookstack_id)) {
      throw new Error(`«${entry.name}»: link и bookstack_id относятся к разным страницам`);
    }
  }
  const id = entry.bookstack_id || (entry.link && (await bookstack.resolvePageId(entry.link)));
  if (!id)
    throw new Error(
      `«${entry.name}»: старый URL BookStack не найден; укажите bookstack_id вручную`,
    );
  return bookstack.getPage(id);
}

function applyMapping(entry, source, target) {
  entry.confluence_id = String(source.id);
  entry.bookstack_id = Number(target.id);
  entry.name = source.title;
  entry.link = target.url;
}

module.exports = { resolveSource, resolveTarget, applyMapping };
