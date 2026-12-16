const {
  parseConfluenceAttachmentImageUrl,
  fetchConfluenceAttachmentBinary,
} = require("./attachments.cjs");
const { fetchJson, fetchBinary } = require("../http.cjs");
const { normalizeLookupKey } = require("../../shared/normalize-title.cjs");

function nextSearchUrl(next, base) {
  // Confluence Cloud возвращает как /wiki/rest/…, так и /rest/…
  const candidate = new URL(next, base + "/");
  const baseUrl = new URL(base);
  if (candidate.origin !== baseUrl.origin || candidate.username || candidate.password)
    throw new Error("Confluence вернул ссылку поиска на другой сервер");
  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  if (candidate.pathname.startsWith("/rest/")) candidate.pathname = basePath + candidate.pathname;
  if (!candidate.pathname.startsWith(basePath + "/rest/api/content/search"))
    throw new Error("Некорректная ссылка пагинации Confluence");
  return candidate.toString();
}

function createConfluenceClient({ base: confluenceBase, user, token }) {
  const confluenceAuthHeader = `Basic ${Buffer.from(`${user}:${token}`).toString("base64")}`;
  const base = String(confluenceBase || "").replace(/\/+$/, "");
  const titleCache = new Map();
  const fullCache = new Map();
  const searchCache = new Map();

  async function searchPages(title, key) {
    const results = new Map();
    const cql = `type = page AND title = ${JSON.stringify(String(title))}`;
    let url = `${base}/rest/api/content/search?cql=${encodeURIComponent(cql)}&limit=100`;
    const seen = new Set();
    while (url) {
      if (seen.has(url)) throw new Error("Повторяющаяся страница результатов поиска Confluence");
      seen.add(url);
      const listing = await fetchJson(url, {
        headers: { Authorization: confluenceAuthHeader, Accept: "application/json" },
      });
      for (const page of listing.results || []) {
        if (normalizeLookupKey(page.title) === key)
          results.set(String(page.id), {
            id: String(page.id),
            title: String(page.title).trim(),
          });
      }
      const next = listing._links?.next;
      if (!next) break;
      url = nextSearchUrl(next, base);
    }
    return [...results.values()];
  }
  const findPagesByTitle = (title) => {
    const key = normalizeLookupKey(title);
    if (!searchCache.has(key)) searchCache.set(key, searchPages(title, key));
    return searchCache.get(key);
  };

  const getTitleById = (id) => {
    const key = String(id);
    if (titleCache.has(key)) return titleCache.get(key);
    const url = `${base}/rest/api/content/${key}`;
    const request = fetchJson(url, {
      headers: { Authorization: confluenceAuthHeader },
    })
      .then((page) => String(page.title || "").trim())
      .catch(() => "");
    titleCache.set(key, request);
    return request;
  };

  const getFullById = (id) => {
    const key = String(id);
    if (fullCache.has(key)) return fullCache.get(key);
    const url = `${base}/rest/api/content/${key}?expand=body.export_view,space,version`;
    const request = fetchJson(url, {
      headers: { Authorization: confluenceAuthHeader },
    }).then((page) => {
      const title = String(page.title || "").trim();
      const html = page.body?.export_view?.value || "";
      const spaceKey = page.space?.key ? String(page.space.key) : "";
      return { id: key, title, html, spaceKey, version: page.version?.number };
    });
    fullCache.set(key, request);
    return request;
  };

  return {
    base,
    getFullById,
    getTitleById,
    findPagesByTitle,
    downloadImage: (src) => {
      if (parseConfluenceAttachmentImageUrl(src, base)) {
        return fetchConfluenceAttachmentBinary({
          src,
          confluenceBase: base,
          confluenceAuthHeader,
        });
      }
      const headers =
        new URL(src).origin === new URL(base).origin ? { Authorization: confluenceAuthHeader } : {};
      return fetchBinary(src, { headers });
    },
  };
}

module.exports = { createConfluenceClient };
