const { fetchJson } = require("../http.cjs");
const { normalizeLookupKey } = require("../../shared/normalize-title.cjs");

async function findOrCreateBook({ bookstackBase, bookstackAuthHeader, desiredName }) {
  const name = String(desiredName || "").trim();
  if (!name) throw new Error("Пустое имя книги для BookStack");

  const like = encodeURIComponent(`%${name}%`);
  const listUrl = `${bookstackBase}/api/books?count=500&filter[name:like]=${like}`;
  const listing = await fetchJson(listUrl, {
    headers: { Authorization: bookstackAuthHeader, Accept: "application/json" },
  });

  const items = Array.isArray(listing.data) ? listing.data : [];
  const exact = items.find((b) => normalizeLookupKey(b.name) === normalizeLookupKey(name));
  if (exact && exact.id) return { id: exact.id, name: exact.name, existed: true };

  const createUrl = `${bookstackBase}/api/books`;
  const created = await fetchJson(createUrl, {
    method: "POST",
    headers: {
      Authorization: bookstackAuthHeader,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      name,
      description_html: `<p>Imported from Confluence.</p>`,
    }),
  });

  return { id: created.id, name: created.name, existed: false };
}

module.exports = { findOrCreateBook };
