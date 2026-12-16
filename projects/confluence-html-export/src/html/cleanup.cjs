function stripConfluenceNoise($, { keepIds, preserveIds }) {
  $("script, style, meta, link, noscript").remove();

  const allowed = new Set([
    "href",
    "src",
    "alt",
    "title",
    "colspan",
    "rowspan",
    "target",
    "rel",
    "width",
    "height",
    "aria-label",
    "aria-hidden",
    "name",
  ]);

  $("*").each((_, el) => {
    const attribs = el.attribs || {};
    for (const [name] of Object.entries(attribs)) {
      if (name === "id" && attribs.id === "__root") continue;
      if (name === "id" && keepIds) continue;
      if (name === "id" && preserveIds && preserveIds.has(attribs.id)) continue;
      if (name === "id" && !keepIds) {
        $(el).removeAttr("id");
        continue;
      }
      if (name === "class") {
        if (el.name === "img") {
          const kept = String(attribs.class || "")
            .split(/\s+/)
            .filter((className) => className.startsWith("c2b-img"))
            .join(" ");
          if (kept) {
            $(el).attr("class", kept);
          } else {
            $(el).removeAttr("class");
          }
          continue;
        }
        $(el).removeAttr("class");
        continue;
      }
      if (name.startsWith("data-")) {
        $(el).removeAttr(name);
        continue;
      }
      if (!allowed.has(name)) {
        if (name === "style") continue;
        $(el).removeAttr(name);
      }
    }
  });
}

module.exports = { stripConfluenceNoise };
