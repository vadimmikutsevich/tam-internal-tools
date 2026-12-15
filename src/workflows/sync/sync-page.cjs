const { events } = require("../events.cjs");
const cheerio = require("cheerio");
const { rewriteConfluenceLinksToBookstack } = require("../../html/links.cjs");
const { transferImages } = require("../transfer-images.cjs");
const { savedAnchorMap } = require("../../html/stable-anchors.cjs");

function logLinkWarnings(linkRewriteStats, log) {
  for (const missing of linkRewriteStats.missingAnchors) {
    log(
      `[warn] Блок #${missing.fragment} на странице ${missing.linkedId} не подтверждён; ссылка ведёт на начало страницы`,
      "warning",
    );
  }
  if (linkRewriteStats.rewritten || linkRewriteStats.disabled) {
    log(
      `[sync] Ссылок заменено ${linkRewriteStats.rewritten}, отключено ${linkRewriteStats.disabled}`,
    );
  }
  if (linkRewriteStats.disabled > 0) {
    for (const item of linkRewriteStats.unresolved.slice(0, 5)) {
      const label = item.title || item.text || item.linkedId || item.href;
      log(`[warn] Отключена ссылка Confluence: ${label} -> ${item.href}`, "warning");
    }
    if (linkRewriteStats.unresolved.length > 5) {
      log(
        `[warn] Ещё отключённых ссылок Confluence: ${linkRewriteStats.unresolved.length - 5}`,
        "warning",
      );
    }
  }
}

function rewritePageLinks(page, targets, { confluence, log }) {
  const $ = cheerio.load(page.html, { decodeEntities: false });
  const linkRewriteStats = rewriteConfluenceLinksToBookstack($, {
    targets,
    confluenceBase: confluence.base,
  });

  logLinkWarnings(linkRewriteStats, log);
  const html = $("body").length
    ? $("body").html()
    : $("#__root").length
      ? $("#__root").html()
      : $.root().html();

  return html || page.html;
}

async function transferPageImages(html, bookstackPageId, context) {
  const { log } = context;
  const { html: content, stats } = await transferImages(html, bookstackPageId, context);
  if (stats.fail > 0)
    throw new Error(
      `Ошибок загрузки изображений: ${stats.fail}. Обновление страницы BookStack отменено.`,
    );
  log(`[sync] Отправка HTML (${(content || html).length} символов)...`);
  return content || html;
}

async function verifySavedAnchors(page, updatedPage, bookstack) {
  const saved =
    updatedPage.raw_html != null || updatedPage.html != null
      ? updatedPage
      : await bookstack.getPage(updatedPage.id);
  const actualAnchors = savedAnchorMap(saved);
  for (const [fragment, alias] of page.anchors || []) {
    if (actualAnchors.get(fragment) !== alias)
      throw new Error(
        `BookStack изменил стабильный якорь #${fragment}; проверьте обработку HTML на сервере`,
      );
  }
}

async function syncPage(page, plan, context) {
  const { bookstack, log, onEvent } = context;
  const target = plan.targets.get(String(page.id));
  if (!target) {
    log(`[skip] Нет в конфиге: "${page.title}"`);
    onEvent({
      type: events.PAGE_SKIPPED,
      id: page.id,
      title: page.title,
      reason: "Нет в карте страниц",
    });
    return false;
  }
  const bookstackPageId = target.page.id;
  log(`[sync] BookStack page_id=${bookstackPageId}, переписываем ссылки...`);
  const html = rewritePageLinks(page, plan.targets, context);
  const content = await transferPageImages(html, bookstackPageId, context);
  const updated = await bookstack.updatePage({
    pageId: bookstackPageId,
    html: content,
    name: page.title,
    log,
  });
  await verifySavedAnchors(page, updated, bookstack);
  target.entry.link = await bookstack.canonicalUrl(updated);
  plan.registry.save();
  log(`[ok] Обновлена страница: "${page.title}" -> ${target.entry.link}`);
  onEvent({ type: events.PAGE_COMPLETED, id: page.id, title: page.title, url: target.url });
  return true;
}

module.exports = { syncPage };
