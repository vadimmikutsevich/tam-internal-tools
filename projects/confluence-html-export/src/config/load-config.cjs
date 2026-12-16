const defaults = require("./defaults.cjs");
const path = require("node:path");
const { parseConfluenceInput, deriveConfluenceBaseFromUrl } = require("../shared/urls.cjs");
const { loadBookstackConfig } = require("../mapping/page-registry.cjs");
const { validateConfig } = require("./validate-config.cjs");

function resolveMode(options) {
  if (options.migrateConfig) return "migrate";
  // В режиме синхронизации dry-run проверяет весь план.
  if (options.syncBookstack) return "sync";
  return options.dryRun ? "export" : "import";
}

function loadConfig(options, env = process.env, cwd = process.cwd()) {
  const { pageId, pageUrl } = options.migrateConfig ? {} : parseConfluenceInput(options.page);
  const mode = resolveMode(options);
  const configPath = path.resolve(cwd, options.config || "bookstack-config.yml");
  const pageMap = ["sync", "migrate"].includes(mode) ? loadBookstackConfig(configPath) : null;
  let bookstackBase =
    options.bookstackBase || env.BOOKSTACK_BASE || pageMap?.data.bookstack_base || "";
  if (!bookstackBase && pageMap) {
    const link = pageMap.entries.find((entry) => entry.link)?.link;
    if (link) bookstackBase = new URL(link).origin;
  }
  const config = {
    ...options,
    mode,
    pageId,
    pageUrl,
    configPath,
    pageMap,
    outDir: path.resolve(cwd, options.outDir || "confluence-export"),
    out: options.out ? path.resolve(cwd, options.out) : null,
    maxDepth: options.maxDepth ?? defaults.maxDepth,
    concurrency: options.concurrency ?? defaults.concurrency,
    maxBytes: options.maxBytes ?? defaults.maxBytes,
    fragment: options.fragment ?? !defaults.fullHtml,
    recursive: options.recursive ?? defaults.recursive,
    keepIds: options.keepIds ?? defaults.keepIds,
    confluenceBase: String(
      options.confluenceBase ||
        (pageUrl ? deriveConfluenceBaseFromUrl(pageUrl) : "") ||
        env.CONFLUENCE_BASE ||
        pageMap?.data.confluence_base ||
        "",
    ).replace(/\/+$/, ""),
    confluenceUser: options.confluenceUser || env.CONFLUENCE_USER,
    confluenceToken: options.confluenceToken || env.CONFLUENCE_TOKEN,
    bookstackBase: String(bookstackBase).replace(/\/+$/, ""),
    bookstackTokenId: options.bookstackTokenId || env.BOOKSTACK_TOKEN_ID,
    bookstackTokenSecret: options.bookstackTokenSecret || env.BOOKSTACK_TOKEN_SECRET,
  };
  validateConfig(config);
  return config;
}

module.exports = { loadConfig };
