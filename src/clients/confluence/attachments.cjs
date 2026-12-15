const { fetchBinary, fetchJson } = require("../http.cjs");

function parseConfluenceAttachmentImageUrl(src, confluenceBase) {
  if (!src || !confluenceBase) return null;
  try {
    const url = new URL(src);
    const base = new URL(confluenceBase);
    if (url.origin !== base.origin) return null;

    const basePath = base.pathname.replace(/\/+$/, "");
    const prefixes = [`${basePath}/download/attachments/`, "/download/attachments/"];
    const prefix = prefixes.find((p) => url.pathname.startsWith(p));
    if (!prefix) return null;

    const rest = url.pathname.slice(prefix.length);
    const parts = rest.split("/");
    if (parts.length < 2 || !parts[0] || !parts[1]) return null;

    return {
      pageId: decodeURIComponent(parts[0]),
      filename: decodeURIComponent(parts.slice(1).join("/")),
    };
  } catch {
    return null;
  }
}

async function fetchConfluenceAttachmentBinary({ src, confluenceBase, confluenceAuthHeader }) {
  const attachment = parseConfluenceAttachmentImageUrl(src, confluenceBase);
  if (!attachment) return null;

  const listUrl = `${confluenceBase}/rest/api/content/${encodeURIComponent(
    attachment.pageId,
  )}/child/attachment?filename=${encodeURIComponent(attachment.filename)}`;

  const list = await fetchJson(
    listUrl,
    {
      headers: {
        Authorization: confluenceAuthHeader,
        Accept: "application/json",
      },
    },
    { attempts: 1 },
  );

  const items = Array.isArray(list.results) ? list.results : [];
  const exact = items.find((item) => String(item.title || "") === attachment.filename);
  const found = exact || items[0];
  if (!found || !found.id) {
    throw new Error(`На странице ${attachment.pageId} нет вложения ${attachment.filename}`);
  }

  const downloadUrl = `${confluenceBase}/rest/api/content/${encodeURIComponent(
    attachment.pageId,
  )}/child/attachment/${encodeURIComponent(found.id)}/download`;

  return await fetchBinary(downloadUrl, {
    headers: {
      Authorization: confluenceAuthHeader,
      Accept: "*/*",
    },
  });
}

module.exports = { parseConfluenceAttachmentImageUrl, fetchConfluenceAttachmentBinary };
