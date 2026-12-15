const { fetchJson } = require("../http.cjs");
const { findOrCreateBook } = require("./books.cjs");
const { createPages } = require("./pages.cjs");
const {
  uploadBookstackGalleryImage,
  deleteBookstackGalleryImagesForPage,
} = require("./gallery.cjs");

function createBookstackClient({ base, tokenId, tokenSecret }, log = () => {}) {
  const bookstackAuthHeader = `Token ${tokenId}:${tokenSecret}`;
  const context = { bookstackBase: base, bookstackAuthHeader, log };
  let booksPromise;

  const listBooks = () => (booksPromise ||= listEntities("books"));
  async function listEntities(entity) {
    const result = [];
    const count = 100;
    for (let offset = 0; ; offset += count) {
      const listing = await fetchJson(`${base}/api/${entity}?count=${count}&offset=${offset}`, {
        headers: { Authorization: bookstackAuthHeader, Accept: "application/json" },
      });
      const items = Array.isArray(listing.data) ? listing.data : [];
      result.push(...items);
      if (items.length < count || offset + items.length >= listing.total) return result;
    }
  }

  return {
    base,

    ...createPages({ context, listBooks }),
    listBooks: () => listEntities("books"),
    listChapters: () => listEntities("chapters"),
    findOrCreateBook: (desiredName) => findOrCreateBook({ ...context, desiredName }),
    uploadImage: (image) => uploadBookstackGalleryImage({ ...context, ...image }),
    deletePageImages: (pageId) => deleteBookstackGalleryImagesForPage({ ...context, pageId }),
  };
}

module.exports = { createBookstackClient };
