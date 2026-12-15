const fs = require("node:fs");
const path = require("node:path");
const { normalizeLookupKey } = require("../shared/normalize-title.cjs");

const { parseDocument, renderDocument } = require("./yaml-document.cjs");
const { saveDocument } = require("./persistence.cjs");
const { acquireRunLock } = require("./file-lock.cjs");

const cleanBase = (value) => String(value || "").replace(/\/+$/, "");

function positiveId(value, label) {
  const id = String(value ?? "");
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))
    throw new Error(`Некорректный ${label}: ${id}`);
  return id;
}

class PageRegistry {
  constructor(configPath, raw = fs.readFileSync(configPath, "utf8")) {
    this.path = path.resolve(configPath);
    this.raw = raw;
    this.snapshot = parseDocument(raw);
    const working = parseDocument(raw);
    this.data = working.data;
    this.entries = working.entries;
    this.validate();
  }

  get size() {
    return this.entries.length;
  }
  *values() {
    for (const entry of this.entries) if (entry.link) yield entry.link;
  }

  validate() {
    const sourceIds = new Set(),
      targetIds = new Set(),
      objects = new Set();
    const legacyNames = new Set();
    for (const entry of this.entries) {
      if (!entry || typeof entry !== "object" || objects.has(entry))
        throw new Error("Некорректная или повторно использованная YAML-запись страницы");
      objects.add(entry);
      if (!String(entry.name || "").trim() && !entry.confluence_id)
        throw new Error("У страницы нет name или confluence_id");
      if (!String(entry.link || "").trim() && !entry.bookstack_id)
        throw new Error(`У страницы «${entry.name}» нет link или bookstack_id`);
      for (const [field, seen] of [
        ["confluence_id", sourceIds],
        ["bookstack_id", targetIds],
      ]) {
        if (entry[field] == null) continue;
        const id = positiveId(entry[field], field);
        if (seen.has(id)) throw new Error(`Повторяющийся ${field}: ${id}`);
        seen.add(id);
      }
      if (!entry.confluence_id) {
        const key = normalizeLookupKey(entry.name);
        if (legacyNames.has(key))
          throw new Error(`Неоднозначное имя без confluence_id: «${entry.name}»`);
        legacyNames.add(key);
      }
    }
  }

  findById(id) {
    return this.entries.find((entry) => String(entry.confluence_id) === String(id));
  }

  findLegacy(title) {
    return this.entries.find(
      (entry) =>
        !entry.confluence_id && normalizeLookupKey(entry.name) === normalizeLookupKey(title),
    );
  }

  assertBases(confluenceBase, bookstackBase) {
    for (const [field, actual] of [
      ["confluence_base", confluenceBase],
      ["bookstack_base", bookstackBase],
    ]) {
      if (this.data[field] && cleanBase(this.data[field]) !== cleanBase(actual)) {
        throw new Error(`Конфиг привязан к другому серверу: ${field}=${this.data[field]}`);
      }
    }
  }

  setBases(confluenceBase, bookstackBase) {
    this.assertBases(confluenceBase, bookstackBase);
    this.data.confluence_base = cleanBase(confluenceBase);
    this.data.bookstack_base = cleanBase(bookstackBase);
  }

  acquireRunLock() {
    return acquireRunLock(this.path);
  }

  render() {
    this.validate();
    return renderDocument(this);
  }

  save() {
    const next = this.render();
    saveDocument(this.path, this.raw, next);
    if (this.raw === next) return;
    this.raw = next;
    this.snapshot = parseDocument(next);
  }
}

function loadBookstackConfig(configPath) {
  return new PageRegistry(configPath);
}

module.exports = { loadBookstackConfig, PageRegistry, positiveId };
