const path = require("node:path");
const fs = require("node:fs");
const yaml = require("js-yaml");
const { loadConfig } = require("../../config/load-config.cjs");
const { parseConfluenceInput, deriveConfluenceBaseFromUrl } = require("../../shared/urls.cjs");
const { createContext } = require("../../workflows/context.cjs");
const defaults = require("../../config/defaults.cjs");

const projectRoot = path.resolve(__dirname, "../../..");
const inputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["documents", "mode"],
  properties: {
    documents: { type: "string", minLength: 1 },
    mode: { enum: ["export", "sync", "import"] },
    recursive: { type: "boolean", default: defaults.recursive },
    maxDepth: { type: "integer", minimum: 0, default: defaults.maxDepth },
    concurrency: { type: "integer", minimum: 1, default: defaults.concurrency },
    maxBytesMb: { type: "integer", minimum: 0, default: defaults.maxBytesMb },
    keepIds: { type: "boolean", default: defaults.keepIds },
    fullHtml: { type: "boolean", default: defaults.fullHtml },
    bookId: { type: "integer", minimum: 1 },
    chapterId: { type: "integer", minimum: 1 },
    bookName: { type: "string" },
  },
};

function bookstackSettings(env, configPath = path.join(projectRoot, "bookstack-config.yml")) {
  let base = env.BOOKSTACK_BASE || "";
  if (!base) {
    try {
      // Ошибки ID проверяем при синхронизации. Они не влияют на наличие токенов.
      const data = yaml.load(fs.readFileSync(configPath, "utf8"));
      base = data?.bookstack_base || "";
      if (!base && Array.isArray(data?.books)) {
        const link = data.books
          .flatMap((book) => (Array.isArray(book?.pages) ? book.pages : []))
          .find((page) => page?.link)?.link;
        if (link) base = new URL(link).origin;
      }
    } catch {
      /* О недостающих настройках сообщит проверка задачи. */
    }
  }
  return {
    base: base.replace(/\/+$/, ""),
    tokenId: env.BOOKSTACK_TOKEN_ID,
    tokenSecret: env.BOOKSTACK_TOKEN_SECRET,
  };
}

function publicSettings(env) {
  const bs = bookstackSettings(env);
  return {
    confluenceBase: env.CONFLUENCE_BASE || "",
    bookstackBase: bs.base,
    confluenceReady: Boolean(env.CONFLUENCE_USER && env.CONFLUENCE_TOKEN),
    bookstackReady: Boolean(bs.base && bs.tokenId && bs.tokenSecret),
  };
}

function prepareInput(input, env) {
  const lines = input.documents.split(/\r?\n/);
  const roots = [];
  const seen = new Set();
  let confluenceBase = env.CONFLUENCE_BASE;
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    let parsed;
    try {
      parsed = parseConfluenceInput(line.trim());
      if (parsed.pageUrl) {
        const url = new URL(parsed.pageUrl);
        if (!/^https?:$/.test(url.protocol) || url.username || url.password)
          throw new Error("Нужна HTTP(S)-ссылка без логина и пароля");
        confluenceBase ||= deriveConfluenceBaseFromUrl(parsed.pageUrl);
        if (deriveConfluenceBaseFromUrl(parsed.pageUrl) !== confluenceBase.replace(/\/+$/, "")) {
          throw new Error("Документы должны относиться к одному настроенному Confluence");
        }
      }
    } catch (error) {
      throw new Error(`Строка ${index + 1}: ${error.message}`, { cause: error });
    }
    if (!seen.has(parsed.pageId)) {
      seen.add(parsed.pageId);
      roots.push({ id: parsed.pageId, pageUrl: parsed.pageUrl });
    }
  }
  if (!roots.length) throw new Error("Добавьте хотя бы один документ");
  if (input.mode === "import" && input.recursive)
    throw new Error(
      "Создание страниц не поддерживает рекурсивный обход. Используйте синхронизацию.",
    );
  if (input.mode === "import" && !input.bookId && !input.chapterId && !input.bookName?.trim()) {
    throw new Error("Выберите книгу, главу или укажите имя новой книги");
  }
  const config = loadConfig(
    {
      page: roots[0].id,
      confluenceBase,
      dryRun: input.mode === "export",
      syncBookstack: input.mode === "sync",
      recursive: input.recursive,
      maxDepth: input.maxDepth,
      concurrency: input.concurrency,
      maxBytes: (input.maxBytesMb ?? defaults.maxBytesMb) * defaults.BYTES_PER_MB,
      keepIds: input.keepIds,
      fragment: !input.fullHtml,
      bookId: input.bookId,
      chapterId: input.chapterId,
      bookName: input.bookName?.trim(),
      bookstackBase: bookstackSettings(env).base,
    },
    env,
    projectRoot,
  );
  return createContext(config, { roots });
}

module.exports = { inputSchema, prepareInput, publicSettings, bookstackSettings, projectRoot };
