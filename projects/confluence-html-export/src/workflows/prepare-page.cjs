const pLimitImport = require("p-limit");
const pLimit = typeof pLimitImport === "function" ? pLimitImport : pLimitImport.default;
const Html = require("../html/page-transform.cjs");

async function fetchAndPreparePage({ id, sourcePageUrl }, { config, confluence }) {
  const page = await confluence.getFullById(id);
  const ids = Html.collectLinkedPageIds(page.html, confluence.base);
  const limit = pLimit(6);
  const titles = await Promise.all(
    [...ids].map((linkedId) =>
      limit(async () => [linkedId, await confluence.getTitleById(linkedId)]),
    ),
  );
  return Html.transformPageHtml(
    page,
    {
      title: id === config.pageId ? String(config.title || "").trim() : "",
      pageUrl: sourcePageUrl,
      confluenceBase: confluence.base,
    },
    new Map(titles),
  );
}

function finalizePageWithWarnings(prepared, config, requiredAnchors = [], log = console.warn) {
  const page = Html.finalizePageHtml(prepared, config, requiredAnchors);
  for (const fragment of page.unresolvedAnchors) {
    log(`[warn] На странице ${page.id} не найден якорь #${fragment}`, "warning");
  }
  return page;
}

module.exports = { fetchAndPreparePage, finalizePageWithWarnings };
