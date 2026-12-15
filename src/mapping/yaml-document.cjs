const yaml = require("js-yaml");

const PAGE_FIELDS = ["name", "link", "confluence_id", "bookstack_id"];
const BASE_FIELDS = ["confluence_base", "bookstack_base"];

function parseDocument(raw) {
  const stack = [];
  const nodes = new WeakMap();
  const data = yaml.load(raw, {
    listener(event, state) {
      if (event === "open") stack.push({ start: state.position, children: [] });
      else {
        const node = stack.pop();
        Object.assign(node, { end: state.position, kind: state.kind, value: state.result });
        if (node.value && typeof node.value === "object") nodes.set(node.value, node);
        if (stack.length) stack[stack.length - 1].children.push(node);
      }
    },
  });
  if (!data || !Array.isArray(data.books)) throw new Error("В конфиге ожидается массив books");
  const entries = data.books.flatMap((book) => {
    if (!book || !Array.isArray(book.pages))
      throw new Error("В каждой книге ожидается массив pages");
    return book.pages;
  });
  return { data, entries, nodes };
}

function renderDocument({ raw, snapshot, data, entries }) {
  const edits = [];
  const newline = raw.includes("\r\n") ? "\r\n" : "\n";
  const update = (original, current, fields, root = false) => {
    const node = snapshot.nodes.get(original);
    if (!node || raw.slice(node.start, node.start + 1) === "{")
      throw new Error("Для автообновления нужен YAML в блочном формате");
    const missing = [];
    for (const field of fields) {
      if (current[field] == null || current[field] === original[field]) continue;
      const index = node.children.findIndex(
        (child, index) => index % 2 === 0 && child.kind === "scalar" && child.value === field,
      );
      if (index >= 0) {
        const value = node.children[index + 1];
        if (!value || value.kind !== "scalar")
          throw new Error(`Ожидается простое значение ${field}`);
        edits.push({
          start: value.start,
          end: value.end,
          text: ` ${JSON.stringify(current[field])}`,
        });
      } else missing.push(`${field}: ${JSON.stringify(current[field])}`);
    }
    if (missing.length) {
      if (root) edits.push({ start: 0, end: 0, text: missing.join(newline) + newline });
      else {
        const indent = " ".repeat(node.start - raw.lastIndexOf("\n", node.start - 1) - 1);
        const end = node.end - (raw.slice(0, node.end).match(/[ \t]*$/)?.[0].length || 0);
        const prefix = raw[end - 1] === "\n" ? "" : newline;
        edits.push({
          start: end,
          end,
          text: prefix + missing.map((line) => indent + line).join(newline) + newline,
        });
      }
    }
  };
  update(snapshot.data, data, BASE_FIELDS, true);
  entries.forEach((entry, index) => update(snapshot.entries[index], entry, PAGE_FIELDS));
  let output = raw;
  for (const edit of edits.sort((a, b) => b.start - a.start))
    output = output.slice(0, edit.start) + edit.text + output.slice(edit.end);
  const parsed = parseDocument(output);
  for (const field of BASE_FIELDS) {
    if (parsed.data[field] !== data[field])
      throw new Error(`Не удалось безопасно обновить ${field} в YAML`);
  }
  entries.forEach((entry, index) => {
    for (const field of PAGE_FIELDS) {
      if (parsed.entries[index]?.[field] !== entry[field])
        throw new Error(`Не удалось безопасно обновить ${field} в YAML`);
    }
  });
  return output;
}

module.exports = { parseDocument, renderDocument };
