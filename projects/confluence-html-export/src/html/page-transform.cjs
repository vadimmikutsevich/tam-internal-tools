const cheerio = require("cheerio");
const { extractConfluencePageIdFromHref } = require("../shared/urls.cjs");
const { classifyConfluenceImages } = require("./images.cjs");
const { humanizeConfluenceLinkText } = require("./links.cjs");
const {
  extractUrlFragment,
  normalizeAnchorsAndLinks,
  preserveReferencedAnchors,
} = require("./anchors.cjs");
const { removeConfluencePageToc } = require("./table-of-contents.cjs");
const { stripConfluenceNoise } = require("./cleanup.cjs");
const { installStableAnchors } = require("./stable-anchors.cjs");

function collectLinkedPageIds(html, confluenceBase) {
  const $ = cheerio.load(html);
  const ids = new Set();
  $("a[href]").each((_, link) => {
    const id = extractConfluencePageIdFromHref($(link).attr("href"), confluenceBase);
    if (id) ids.add(id);
  });
  return ids;
}

function transformPageHtml(page, { title: titleOverride, pageUrl, confluenceBase }, titleById) {
  const id = page.id;
  const title = titleOverride || page.title || `Confluence page ${id}`;

  if (!String(page.html || "").trim()) {
    throw new Error(`Confluence вернул пустой body.export_view (pageId=${id})`);
  }
  const html = `<div id="__root">${page.html}</div>`;

  const $ = cheerio.load(html, { decodeEntities: false });
  classifyConfluenceImages($);
  removeConfluencePageToc($);

  // Вместо URL показываем заголовок страницы Confluence.
  humanizeConfluenceLinkText($, {
    currentPageId: id,
    confluenceBase,
    titleById,
    rewriteSamePageHrefToHash: true,
  });

  // Обрабатываем переходы внутри страницы.
  const normalized = normalizeAnchorsAndLinks($, {
    pageUrl: pageUrl || null,
    pageId: id,
    confluenceBase,
    rewriteSelfLinks: true,
  });

  // После нормализации остаются только межстраничные переходы и локальные якоря.
  const linkedIds = new Set();
  const linkedAnchors = [];
  $("a[href]").each((_, a) => {
    const href = String($(a).attr("href") || "").trim();
    const pid = extractConfluencePageIdFromHref(href, confluenceBase);
    if (pid && pid !== String(id)) {
      linkedIds.add(pid);
      const fragment = extractUrlFragment(href, confluenceBase);
      if (fragment) linkedAnchors.push({ pageId: pid, fragment });
    }
  });

  // Для режима --no-fragment сохраняем весь документ до второго прохода.
  const preparedHtml = $.root().html();

  return {
    id: String(id),
    title,
    sourceTitle: page.title,
    preparedHtml,
    preserveIds: [...normalized.preserveIds],
    linkedIds,
    linkedAnchors,
  };
}

function finalizePageHtml(prepared, { keepIds, fragment, mode }, requiredAnchors = []) {
  const $ = cheerio.load(prepared.preparedHtml, { decodeEntities: false });
  const preserveIds = new Set(prepared.preserveIds || []);
  const unresolved = preserveReferencedAnchors($, {
    fragments: requiredAnchors,
    preserveIds,
  });
  const anchors = mode === "sync" ? installStableAnchors($, preserveIds) : undefined;

  stripConfluenceNoise($, {
    keepIds: Boolean(keepIds),
    preserveIds,
  });

  let html;
  if (fragment) {
    html = $("body").length ? $("body").html() || "" : $.root().html();
  } else {
    html = $.root().html();
  }

  return {
    id: prepared.id,
    title: prepared.title,
    sourceTitle: prepared.sourceTitle,
    anchors,
    linkedIds: prepared.linkedIds,
    html,
    unresolvedAnchors: unresolved,
  };
}

module.exports = { transformPageHtml, finalizePageHtml, collectLinkedPageIds };
