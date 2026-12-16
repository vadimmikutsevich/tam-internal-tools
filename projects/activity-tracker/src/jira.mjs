import { setTimeout as wait } from "node:timers/promises";
import { check, ReportError } from "./config.mjs";
import { shift, calendar } from "./dates.mjs";

export function candidateQuery({ jira, ids }, { from, to }) {
  // JQL uses the caller's time zone. Filter exact local dates after loading the histories.
  const start = shift(from, -2),
    end = shift(to, 2);
  const during = 'DURING ("' + start + '", "' + end + '")';
  const accounts = "(" + ids.map((id) => '"' + id + '"').join(",") + ")";
  return (
    "project = " +
    jira.project +
    " AND ((creator IN " +
    accounts +
    ' AND created >= "' +
    start +
    '" AND created < "' +
    end +
    '") OR assignee WAS IN ' +
    accounts +
    " " +
    during +
    " OR status CHANGED " +
    during +
    ") ORDER BY key ASC"
  );
}

function jiraClient(settings, request) {
  const { cloud, email, token } = settings;
  const base = cloud
    ? "https://api.atlassian.com/ex/jira/" + cloud
    : "https://gambchamp.atlassian.net";
  const headers = {
    Authorization: "Basic " + Buffer.from(email + ":" + token).toString("base64"),
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  return async function call(path, data) {
    for (let attempt = 0; ; attempt++) {
      const response = await request(base + "/rest/api/3/" + path, {
        method: data === undefined ? "GET" : "POST",
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify(data),
      });
      if (response.status === 403 && path.startsWith("user/search"))
        throw new ReportError(
          "Jira не разрешила поиск сотрудников по email. Проверь доступ к поиску пользователей.",
        );
      const delay = Number(response.headers?.get("Retry-After") || 2);
      if (response.status === 429 && attempt === 0 && delay >= 0 && delay <= 10) {
        await wait(delay * 1000);
        continue;
      }
      const hint = {
        400: "Проверь ключ проекта и ID пользователей.",
        401: "Проверь email, токен и Cloud ID.",
        403: "Нет доступа к проекту или истории изменений.",
        429: "Превышен лимит запросов. Повтори позже.",
      };
      check(
        response.ok,
        "Jira HTTP " + response.status + ". " + (hint[response.status] ?? "Повтори запрос позже."),
      );
      return response.json();
    }
  };
}

function matchUser(users, email) {
  const exact = users.filter((user) => user.emailAddress?.trim().toLowerCase() === email);
  if (exact.length === 1) return exact[0];
  // Jira can search by the full address but omit emailAddress from the profile.
  const [only] = users;
  if (
    users.length === 1 &&
    !only.emailAddress?.trim() &&
    only.accountType === "atlassian" &&
    only.active === true
  )
    return only;
}

export async function getJiraReport(settings, range, request = fetch) {
  const call = jiraClient(settings, request);
  const { people } = settings.config;
  const ids = [];
  const names = [];
  const missing = [];
  for (const { email } of people) {
    const users = await call("user/search?query=" + encodeURIComponent(email));
    check(Array.isArray(users), "Jira вернула некорректный результат поиска сотрудников.");
    const match = matchUser(users, email);
    const id = /^[\w:.-]+$/.test(match?.accountId ?? "") ? match.accountId : null;
    if (!id) {
      const reason = !users.length
        ? "нет результатов"
        : users.length > 1
          ? "несколько совпадений"
          : "нет подходящего аккаунта";
      missing.push(email + " (" + reason + ")");
    }
    ids.push(id);
    names.push(match?.emailAddress?.trim() ? undefined : match?.displayName);
  }
  const known = ids.filter(Boolean);
  check(
    new Set(known).size === known.length,
    "Jira вернула одинаковый аккаунт для разных адресов.",
  );
  const issues = known.length ? await getIssues({ ...settings, ids: known }, range, request) : [];
  const rows = aggregate(issues, { ...settings, ids }, range);
  return {
    rows: rows.map((row, i) => (ids[i] ? { ...row, jiraName: names[i] } : {})),
    warning: missing.length
      ? "Не удалось сопоставить с Jira: " +
        missing.join(", ") +
        ". Эти сотрудники не учтены в итогах Jira."
      : undefined,
  };
}

export async function getIssues(settings, range, request = fetch) {
  const post = jiraClient(settings, request);
  async function* pages(path, body, key) {
    let nextPageToken;
    const seen = new Set();
    do {
      const page = await post(path, { ...body, nextPageToken });
      check(
        Array.isArray(page[key]) && !(page.isLast === false && !page.nextPageToken),
        "Jira вернула неполные данные.",
      );
      yield* page[key];
      nextPageToken = page.nextPageToken;
      check(!seen.has(nextPageToken), "Jira вернула повторную страницу.");
      seen.add(nextPageToken);
    } while (nextPageToken);
  }
  const issues = new Map();
  try {
    for await (const issue of pages(
      "search/jql",
      {
        jql: candidateQuery(settings, range),
        fields: ["summary", "created", "creator", "status", "assignee"],
        maxResults: 100,
      },
      "issues",
    )) {
      issues.set(String(issue.id), { key: issue.key, fields: issue.fields, events: [] });
    }
    const ids = [...issues.keys()];
    for (let i = 0; i < ids.length; i += 1000) {
      for await (const row of pages(
        "changelog/bulkfetch",
        { issueIdsOrKeys: ids.slice(i, i + 1000), fieldIds: ["assignee", "status"] },
        "issueChangeLogs",
      )) {
        const issue = issues.get(String(row.issueId));
        for (const history of row.changeHistories) {
          const time = history.created;
          const at =
            typeof time === "number" ? (time < 1e11 ? time * 1000 : time) : Date.parse(time);
          check(Number.isFinite(at), "Неверная дата в истории Jira.");
          issue.events.push({ at, author: history.author?.accountId, items: history.items });
        }
      }
    }
    return [...issues.values()];
  } catch (e) {
    if (e instanceof ReportError) throw e;
    throw new ReportError(
      "Не удалось прочитать данные Jira. Проверь сеть, токен и доступ к проекту.",
    );
  }
}

export function aggregate(issues, { jira, config, ids }, { from, to }) {
  const day = calendar(config.timezone);
  const rows = ids.map(() => ({ created: [], assigned: [], resolved: [] }));
  const inside = (date) => date >= from && date <= to;
  const finished = new Set([...jira.resolvedStatuses, ...(jira.closedStatuses ?? [])]);
  const field = (item) => item.fieldId ?? item.field;
  for (const { key, fields, events } of issues) {
    const created = Date.parse(fields.created);
    if (day(created) > to) continue;
    const ticket = { key, summary: fields.summary };
    if (inside(day(created)))
      rows[ids.indexOf(fields.creator?.accountId)]?.created.push({ ...ticket, date: day(created) });
    events.sort((a, b) => a.at - b.at);
    // Roll back to the initial state, including issues whose assignment predates the report.
    let assignee = fields.assignee?.accountId,
      status = fields.status.name;
    for (const event of events.toReversed()) {
      for (const item of event.items) {
        if (field(item) === "assignee") assignee = item.from;
        if (field(item) === "status") status = item.fromString;
      }
    }
    const assigned = new Map(),
      resolved = new Map();
    let since = created;
    function interval(until) {
      if (until <= since || day(since) > to || finished.has(status) || assigned.has(assignee))
        return;
      if (until === Infinity || day(until - 1) >= from)
        assigned.set(assignee, day(since) < from ? from : day(since));
    }
    for (const { at, items, author } of events) {
      interval(at);
      for (const item of items) {
        if (field(item) === "assignee") assignee = item.to;
        if (field(item) === "status") {
          status = item.toString;
          if (jira.resolvedStatuses.includes(status) && inside(day(at)) && !resolved.has(author))
            resolved.set(author, day(at));
        }
      }
      since = at;
    }
    interval(Infinity);
    for (const [id, date] of assigned) rows[ids.indexOf(id)]?.assigned.push({ ...ticket, date });
    for (const [id, date] of resolved) rows[ids.indexOf(id)]?.resolved.push({ ...ticket, date });
  }
  return rows;
}
