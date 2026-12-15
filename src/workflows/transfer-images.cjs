const { events } = require("./events.cjs");
const cheerio = require("cheerio");
const pLimitImport = require("p-limit");
const pLimit = typeof pLimitImport === "function" ? pLimitImport : pLimitImport.default;
const { absolutizeMaybe } = require("../shared/urls.cjs");
const {
  CONTENT_TYPE_EXTENSIONS,
  guessContentTypeByPathname,
  sanitizeImageName,
  imageNameFromUrl,
  parseDataUri,
  preferredBookstackImageUrl,
} = require("../shared/images.cjs");

const defaults = require("../config/defaults.cjs");

function collectImages($, base) {
  return $("img")
    .toArray()
    .map((element) => {
      const image = $(element);
      const src = absolutizeMaybe(image.attr("src"), base);
      if (src) image.attr("src", src);
      return { image, src: String(src || "").trim(), alt: image.attr("alt") };
    });
}

function prepareImageUpload({ src, alt }, downloaded, maxBytes) {
  if (!downloaded) throw new Error("Не удалось прочитать изображение из data URI");
  if (maxBytes && downloaded.bytes.length > maxBytes) {
    throw new Error(
      `Размер изображения ${downloaded.bytes.length} байт превышает лимит ${maxBytes}`,
    );
  }
  const contentType =
    String(downloaded.contentType || "")
      .split(";")[0]
      .trim() || guessContentTypeByPathname(src);
  const name = sanitizeImageName(alt || "", "") || imageNameFromUrl(src, contentType);
  const extension = CONTENT_TYPE_EXTENSIONS.get(contentType.toLowerCase()) || ".png";
  return { name: sanitizeImageName(name, extension), contentType, bytes: downloaded.bytes };
}

async function uploadImage(item, pageId, { confluence, bookstack, config, log }) {
  const data = item.src.startsWith("data:")
    ? parseDataUri(item.src)
    : await confluence.downloadImage(item.src);
  const payload = prepareImageUpload(item, data, config.maxBytes ?? defaults.maxBytes);
  const uploaded = await bookstack.uploadImage({ pageId, ...payload });
  const url = preferredBookstackImageUrl(uploaded);
  if (!url) throw new Error("BookStack не вернул URL изображения");
  log(`[images] Загружено ${payload.name} -> ${url}`);
  return { url, href: uploaded.url || url };
}

function replaceImageReferences({ image, src }, { url, href }) {
  image.attr("src", url);
  const parent = image.parent("a[href]");
  if (parent.attr("href") === src) parent.attr("href", href);
}

async function transferSingleImage(item, batch) {
  const { src } = item;
  const { context, bookstackOrigin, uploads, stats, pageId } = batch;
  if (!src) return;
  try {
    if (!src.startsWith("data:") && new URL(src).origin === bookstackOrigin) {
      stats.skipped++;
      return;
    }
    // Повторные ссылки ждут одной загрузки, даже при параллельной обработке.
    if (!uploads.has(src)) uploads.set(src, uploadImage(item, pageId, context));
    replaceImageReferences(item, await uploads.get(src));
    stats.ok++;
  } catch (error) {
    stats.fail++;
    context.log(
      `[warn] Не удалось загрузить изображение в BookStack: ${src.startsWith("data:") ? "data URI" : src}\n${error.message}`,
      "warning",
    );
  }
}

async function transferImages(html, pageId, context) {
  const { config, confluence, bookstack, onEvent, log } = context;
  const $ = cheerio.load(html, { decodeEntities: false });
  const images = collectImages($, confluence.base);
  const total = images.length;
  const bookstackOrigin = new URL(bookstack.base).origin;
  const limit = pLimit(config.concurrency ?? defaults.concurrency);
  let completed = 0;
  onEvent({ type: events.IMAGES, total, completed });
  const deleted = total ? await bookstack.deletePageImages(pageId) : 0;
  const stats = { ok: 0, fail: 0, skipped: 0, deleted };
  const batch = { context, pageId, bookstackOrigin, stats, uploads: new Map() };
  await Promise.all(
    images.map((item) =>
      limit(async () => {
        await transferSingleImage(item, batch);
        onEvent({ type: events.IMAGES, total, completed: ++completed });
      }),
    ),
  );
  onEvent({ type: events.IMAGES_FINISHED, failed: stats.fail });
  log(
    `[images] Удалено ${deleted}, обработано ${stats.ok}, ошибок ${stats.fail}, пропущено ${stats.skipped}`,
    stats.fail ? "warning" : "info",
  );
  return { html: $("body").length ? $("body").html() : $.root().html(), stats };
}

module.exports = { transferImages };
