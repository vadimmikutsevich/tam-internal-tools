import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "dotenv";
import yaml from "js-yaml";

export const root = resolve(import.meta.dirname, "..");
export class ReportError extends Error {}
export function check(ok, message) {
  if (!ok) throw new ReportError(message);
}

function optional(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
}

const nonempty = (v) => typeof v === "string" && v.trim().length > 0;
const list = (a) => Array.isArray(a) && a.length > 0;
const unique = (a) => new Set(a).size === a.length;

export function loadSettings(dir = root) {
  const raw = optional(resolve(dir, "activity-config.yml"));
  check(
    raw !== undefined,
    "Создай activity-config.yml из activity-config.example.yml и укажи почту сотрудников.",
  );
  let cfg;
  try {
    cfg = yaml.load(raw, {
      schema: yaml.JSON_SCHEMA,
    });
  } catch (e) {
    throw new ReportError(
      "Ошибка YAML. Проверь структуру и отступы" +
        (e.mark ? " в строке " + (e.mark.line + 1) : "") +
        ".",
    );
  }
  const { jira, employees, channels = [], timezone } = cfg ?? {};
  check(
    (nonempty(timezone) && Intl.supportedValuesOf("timeZone").includes(timezone)) ||
      timezone === "UTC",
    "Проверь timezone в YAML.",
  );
  check(
    nonempty(jira?.project) &&
      /^[A-Z][A-Z0-9_]*$/.test(jira.project) &&
      Number.isSafeInteger(jira.boardId) &&
      jira.boardId > 0,
    "Проверь jira.project и jira.boardId.",
  );
  check(
    list(jira.resolvedStatuses) &&
      Array.isArray(jira.closedStatuses ?? []) &&
      [...jira.resolvedStatuses, ...(jira.closedStatuses ?? [])].every(nonempty),
    "Проверь статусы Jira в YAML.",
  );
  check(
    Array.isArray(channels) &&
      channels.every(
        (c) =>
          nonempty(c?.name) &&
          /^[\p{L}\d_.-]+$/u.test(c.name) &&
          ["internal", "brand", "b2b"].includes(c.type),
      ) &&
      unique(channels.map((c) => c.name)),
    "Проверь список channels, типы и названия без #.",
  );
  check(
    list(employees) &&
      employees.every(
        (p) => nonempty(p?.email) && /^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/.test(p.email.trim()),
      ),
    "В employees укажи email каждого сотрудника, например anna@example.com.",
  );
  const people = employees.map((p) => ({ email: p.email.trim().toLowerCase() }));
  check(unique(people.map((p) => p.email)), "Повторяется email сотрудника.");
  const env = { ...parse(optional(resolve(dir, ".env")) ?? ""), ...process.env };
  const { JIRA_EMAIL: email, JIRA_API_TOKEN: token, JIRA_CLOUD_ID: cloud } = env;
  check(!cloud || /^[a-z0-9-]+$/i.test(cloud), "Проверь JIRA_CLOUD_ID.");
  const ready = Boolean(email && token && !people.some((p) => p.email.endsWith("@example.com")));
  return {
    config: {
      timezone,
      project: jira.project,
      boardId: jira.boardId,
      ready,
      channels: channels.map(({ name, type }) => ({ name, type })),
      people,
    },
    jira,
    email,
    token,
    cloud,
  };
}
