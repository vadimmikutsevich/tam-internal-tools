const { decodeFragment } = require("./stable-anchors.cjs");

function normalizeComparableText(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isTableOfContents($, candidate, headingById) {
  if (!candidate.length || !headingById.size) return false;
  const allowed = new Set(["div", "nav", "ul", "ol", "li", "a", "span"]);
  if (
    candidate
      .find("*")
      .toArray()
      .some((el) => !allowed.has(el.name))
  )
    return false;
  const links = candidate.find("a[href]").toArray();
  if (links.length < 2) return false;
  let matches = 0;
  for (const link of links) {
    const href = String($(link).attr("href") || "").trim();
    if (!href.startsWith("#")) return false;
    const id = decodeFragment(href.slice(1));
    if (!headingById.has(id)) return false;
    const text = normalizeComparableText($(link).text());
    if (text && text === headingById.get(id)) matches++;
  }
  return matches / links.length >= 0.6;
}

function removeConfluencePageToc($) {
  let removed = 0;

  const headingById = new Map();
  $("h1,h2,h3,h4,h5,h6").each((_, heading) => {
    const id = String($(heading).attr("id") || "").trim();
    if (!id) return;
    headingById.set(id, normalizeComparableText($(heading).text()));
  });

  const removeCandidate = ($candidate) => {
    if (!$candidate || !$candidate.length) return false;
    $candidate.remove();
    removed += 1;
    return true;
  };

  const macroSelectors = [
    '[data-macro-name="toc"]',
    '[data-macro-name="table-of-contents"]',
    ".toc-macro",
    ".toc",
    ".table-of-contents",
    ".confluenceTableOfContents",
  ];

  for (const selector of macroSelectors) {
    $(selector).each((_, el) => {
      const $candidate = $(el);
      if (isTableOfContents($, $candidate, headingById)) removeCandidate($candidate);
    });
  }

  const $root = $("#__root").first();
  if (!$root.length) return { removed };

  const children = $root.children().toArray();
  const firstHeadingIndex = children.findIndex((el) =>
    /^h[1-6]$/i.test(String(el.tagName || el.name || "")),
  );
  if (firstHeadingIndex <= 0) return { removed };

  const candidatesBeforeHeading = children.slice(0, firstHeadingIndex);
  const meaningful = candidatesBeforeHeading.filter((el) => {
    const text = String($(el).text() || "").trim();
    const hasList = $(el).is("ul,ol") || $(el).find("ul,ol").length > 0;
    return text || hasList;
  });
  if (meaningful.length !== 1) return { removed };

  const $candidate = $(meaningful[0]);
  if (
    ($candidate.is("ul,ol") || $candidate.children("ul,ol").length === 1) &&
    isTableOfContents($, $candidate, headingById)
  ) {
    removeCandidate($candidate);
  }

  return { removed };
}

module.exports = { removeConfluencePageToc };
