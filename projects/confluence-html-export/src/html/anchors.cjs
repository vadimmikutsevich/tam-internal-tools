const { absolutizeMaybe } = require("../shared/urls.cjs");

function extractUrlFragment(href, base) {
  let fragment;
  try {
    fragment = new URL(absolutizeMaybe(href, base)).hash.slice(1);
  } catch {
    return "";
  }
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

const normalizeText = (text, { treatHyphenAsSpace } = {}) => {
  let t = String(text || "")
    .trim()
    .toLowerCase();
  if (!t) return "";
  if (treatHyphenAsSpace) t = t.replace(/-/g, " ");
  t = t.replace(/\s+/g, " ");
  t = t.replace(/[^\p{L}\p{N}]+/gu, " ");
  t = t.replace(/\s+/g, " ").trim();
  return t;
};

const normalizeHash = (hash) => {
  if (!hash) return "";
  let h = String(hash).trim();
  if (!h) return "";
  if (h.startsWith("#")) h = h.slice(1);
  try {
    h = decodeURIComponent(h);
  } catch {
    // Используем исходное значение.
  }
  h = h.replace(/[.)\]]+$/g, "");
  return h;
};

const isSameConfluencePage = (hrefAbs, pageId) => {
  if (!hrefAbs) return false;
  try {
    const u = new URL(hrefAbs);
    return new RegExp(`/pages/${pageId}(?:/|$)`, "i").test(u.pathname);
  } catch {
    return false;
  }
};

const getNiceAnchorText = ($, anchorToken) => {
  const token = String(anchorToken || "").trim();
  if (!token) return "";

  const byId = $(`[id="${token}"]`);
  if (byId && byId.length) {
    const t = String(byId.first().text() || "").trim();
    if (t) return t;
  }

  return token.replace(/-/g, " ");
};

function normalizeSelfLinks($, { pageId, confluenceBase, rewriteSelfLinks = true }, preserveIds) {
  let rewrittenSelfLinks = 0;
  $("a[href]").each((_, a) => {
    const href = String($(a).attr("href") || "").trim();
    if (!href) return;

    if (href.startsWith("#")) {
      const t = normalizeHash(href);
      if (t) preserveIds.add(t);
      return;
    }

    if (!rewriteSelfLinks) return;
    const absoluteUrl = absolutizeMaybe(href, confluenceBase);
    if (!absoluteUrl.includes("#") || !isSameConfluencePage(absoluteUrl, pageId)) return;
    const fragment = normalizeHash(new URL(absoluteUrl).hash);
    if (!fragment) return;

    $(a).attr("href", `#${fragment}`);
    preserveIds.add(fragment);
    rewrittenSelfLinks++;
    const currentText = String($(a).text() || "").trim();
    const looksLikeUrl =
      /^https?:\/\//i.test(currentText) &&
      currentText.includes(`/pages/${pageId}`) &&
      currentText.includes("#");
    if (looksLikeUrl || currentText === absoluteUrl || currentText === href) {
      const label = getNiceAnchorText($, fragment);
      if (label) $(a).text(label);
    }
  });
  return rewrittenSelfLinks;
}

function buildHeadingIndex($, preserveIds) {
  const headings = $("h1,h2,h3,h4,h5,h6").toArray();
  const headingByText = new Map();
  headings.forEach((h) => {
    const text = $(h).text();
    const key = normalizeText(text);
    if (!key) return;
    if (!headingByText.has(key)) headingByText.set(key, h);
    const id = $(h).attr("id");
    if (id) preserveIds.add(String(id));
  });

  return headingByText;
}

function resolveIdAnchors($, headingByText, preserveIds) {
  $('a[href^="#id-"]').each((_, a) => {
    const href = String($(a).attr("href") || "").trim();
    const desiredId = normalizeHash(href);
    const linkText = $(a).text();
    const key = normalizeText(linkText);
    if (!desiredId || !key) return;
    preserveIds.add(desiredId);

    const heading = headingByText.get(key);
    if (!heading) return;
    const currentId = $(heading).attr("id");
    if (!currentId) {
      $(heading).attr("id", desiredId);
    }
    preserveIds.add($(heading).attr("id"));
  });
}

function resolveTextAnchors($, headingByText, preserveIds) {
  $('a[href^="#"]').each((_, a) => {
    const href = String($(a).attr("href") || "").trim();
    if (!href || href.startsWith("#id-")) return;
    const decoded = normalizeHash(href);
    if (!decoded) return;

    const key = normalizeText(decoded, { treatHyphenAsSpace: true });
    if (!key) return;
    const heading = headingByText.get(key);
    if (!heading) return;

    let headingId = $(heading).attr("id");
    if (!headingId) {
      headingId = `id-${$(heading).text().trim().replace(/\s+/g, "")}`;
      $(heading).attr("id", headingId);
    }
    preserveIds.add(headingId);
    $(a).attr("href", `#${headingId}`);
  });
}

function preserveNamedAnchors($, preserveIds) {
  $("[name]").each((_, el) => {
    const name = String($(el).attr("name") || "").trim();
    if (!name) return;
    if (!$(el).attr("id")) $(el).attr("id", name);
    preserveIds.add(name);
  });
}

function normalizeAnchorsAndLinks($, options) {
  const preserveIds = new Set(["__root"]);
  const rewrittenSelfLinks = normalizeSelfLinks($, options, preserveIds);
  const headings = buildHeadingIndex($, preserveIds);
  resolveIdAnchors($, headings, preserveIds);
  resolveTextAnchors($, headings, preserveIds);
  preserveNamedAnchors($, preserveIds);
  return { preserveIds, rewrittenSelfLinks, pageUrl: options.pageUrl || null };
}

function preserveReferencedAnchors($, { fragments, preserveIds }) {
  // Фрагменты уже декодированы при сборе ссылок.
  const unresolved = [];
  const elementsWithAnchors = $("[id], [name]").toArray();

  for (const fragment of fragments) {
    const exact = elementsWithAnchors.find((el) => {
      const id = String($(el).attr("id") || "");
      const name = String($(el).attr("name") || "");
      return id === fragment || name === fragment;
    });

    if (exact) {
      const currentId = $(exact).attr("id");
      if (!currentId) $(exact).attr("id", fragment);
      if (currentId) preserveIds.add(currentId);
      preserveIds.add(fragment);
      continue;
    }
    unresolved.push(fragment);
  }

  return unresolved;
}

module.exports = { extractUrlFragment, normalizeAnchorsAndLinks, preserveReferencedAnchors };
