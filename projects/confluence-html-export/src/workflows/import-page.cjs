const { events } = require("./events.cjs");
const { extractConfluenceSpaceKeyFromUrl } = require("../shared/urls.cjs");
const { fetchAndPreparePage, finalizePageWithWarnings } = require("./prepare-page.cjs");
const { transferImages } = require("./transfer-images.cjs");
const { checkpoint } = require("./cancellation.cjs");

async function resolveBookId(config, bookstack, log) {
  const { pageUrl } = config;
  let bookId = config.bookId;
  // Без заданной книги и главы подбираем книгу по названию.
  if (!bookId && !config.chapterId) {
    const derivedSpace = pageUrl ? extractConfluenceSpaceKeyFromUrl(pageUrl) : "";
    const desiredBookName =
      (config.bookName && String(config.bookName).trim()) ||
      (derivedSpace ? `Confluence: ${derivedSpace}` : "Confluence Imports");

    log(`[info] Поиск книги «${desiredBookName}»`);
    const book = await bookstack.findOrCreateBook(desiredBookName);
    bookId = book.id;
    log(`[info] Книга ${book.id} ${book.existed ? "найдена" : "создана"}`);
  }

  return bookId;
}

async function importPage(context) {
  const { config, confluence, bookstack, signal, onEvent = () => {}, log = console.log } = context;
  checkpoint(signal);
  onEvent({ type: events.PAGE_STARTED, phase: "import", id: config.pageId });
  const { pageId, pageUrl } = config;

  const bookId = await resolveBookId(config, bookstack, log);
  const rootRendered = finalizePageWithWarnings(
    await fetchAndPreparePage(
      { id: String(pageId), sourcePageUrl: pageUrl },
      { config, confluence },
    ),
    config,
    [],
    log,
  );
  const payload = {
    name: rootRendered.title,
    html: rootRendered.html,
  };
  if (config.chapterId) payload.chapter_id = config.chapterId;
  if (bookId) payload.book_id = bookId;

  const created = await bookstack.createPage(payload);

  onEvent({ type: events.PAGE_CREATED, id: config.pageId, bookstackId: created.id });
  log(`[ok] Создана страница BookStack ${created.id} «${created.name}»`);

  if (created.id) {
    const galleryImages = await transferImages(rootRendered.html, created.id, {
      ...context,
      log,
      onEvent,
    });
    if (galleryImages.stats.ok || galleryImages.stats.fail) {
      await bookstack.updatePage({
        pageId: created.id,
        html: galleryImages.html || rootRendered.html,
        name: rootRendered.title,
      });
    }
  }

  if (created.slug && created.book_slug) {
    log(
      `[ok] Предполагаемый URL: ${bookstack.base}/books/${created.book_slug}/page/${created.slug}`,
    );
  }
  onEvent({
    type: events.PAGE_COMPLETED,
    id: config.pageId,
    title: rootRendered.title,
    url:
      created.slug && created.book_slug
        ? `${bookstack.base}/books/${created.book_slug}/page/${created.slug}`
        : null,
  });
}

module.exports = { importPage };
