import assert from "node:assert/strict";
import test from "node:test";
import { parseThreads } from "../src/slack.mjs";
import { channelBreakdown, detailItems } from "../src/report.mjs";

const report = {
  config: {
    people: [{ email: "one@example.com" }, { email: "two@example.com" }],
    channels: [{ name: "support" }],
  },
  range: { from: "2026-09-01", to: "2026-09-30" },
};
const url = "https://team.slack.com/archives/C123/p1790772153774219";
const line = "2026-09-30 | one@example.com | #support | " + url;
const missing = line.replace(url, "team.slack.com/archives/…/p1790772153774219  link not found");

test("skips truncated links and handles Markdown escapes and PARTIAL", () => {
  const escaped = line.replace("https:", "https\\:") + "\\";
  const result = parseThreads(
    [missing + "\\", escaped, line.replace("one@", "two@"), "PARTIAL"].join("\r\n"),
    report,
  );
  assert.equal(result.partial, true);
  assert.deepEqual(
    result.skipped.map((x) => x.line),
    [1],
  );
  assert.equal(result.accepted, 2);
  assert.equal(result.threads[0][0].url, url);
  assert.equal(result.threads[0][0].key, result.threads[1][0].key);
});

test("keeps valid rows and reports bad dates, participants, channels and links", () => {
  const result = parseThreads(
    [
      line.replace("09-30", "10-01"),
      line.replace("one@", "unknown@"),
      line.replace("#support", "#other"),
      line.replace("slack.com", "slack.com.invalid"),
      line + "?thread_ts=abc",
      line,
    ].join("\n"),
    report,
  );
  assert.equal(result.partial, true);
  assert.equal(result.accepted, 1);
  assert.deepEqual(
    result.skipped.map((x) => x.line),
    [1, 2, 3, 4, 5],
  );
});

test("deduplicates by parent thread and keeps the earliest date", () => {
  const reply = line
    .replace("09-30", "09-21")
    .replace(url, url.replace("4219", "4220") + "?thread_ts=1790772153.774219");
  const result = parseThreads([line, reply, "PARTIAL"].join("\n"), report);
  assert.equal(result.partial, true);
  assert.equal(result.threads[0].length, 1);
  assert.equal(result.threads[0][0].date, "2026-09-21");
  assert.equal(result.threads[0][0].url, url);
});

test("a failed import cannot replace a report with zeroes", () => {
  for (const text of ["", missing, "PARTIAL", missing + "\nEMPTY", "PARTIAL\nEMPTY"])
    assert.throws(() => parseThreads(text, report));
  assert.deepEqual(parseThreads("EMPTY", report).threads, [[], []]);
});

test("channel totals count shared threads once, details filter by employee and channel", () => {
  const config = { ...report.config, channels: [{ name: "support" }, { name: "brand" }] };
  const other = line.replace("4219", "4220");
  const brand = line.replace("#support", "#brand").replace("C123", "C456");
  const { threads, ...slackImport } = parseThreads(
    [line, line, line.replace("one@", "two@"), other, brand].join("\n"),
    { ...report, config },
  );
  const rows = threads.map((slack) => ({ slack }));
  const channels = channelBreakdown({ config, rows, slackImport });
  assert.deepEqual(
    channels.map((c) => [c.name, ...c.counts, c.total]),
    [
      ["support", 2, 1, 2],
      ["brand", 1, 0, 1],
    ],
  );
  const filter = { key: "slack", channel: "support" };
  assert.deepEqual(
    detailItems(rows, { ...filter, i: 1 }).map((t) => t.url),
    [url],
  );
  assert.equal(detailItems(rows, { ...filter, i: 0 }).length, 2);
  assert.equal(detailItems(rows, filter).length, 2);
  assert.equal(detailItems(rows, { key: "slack", i: 0 }).length, 3);
});

test("unknown counts are distinct from confirmed zeroes", () => {
  const { config } = report;
  const rows = [{}, {}];
  assert.deepEqual(channelBreakdown({ config, rows })[0].counts, [null, null]);
  rows[0].slack = [];
  rows[1].slack = [];
  const [partial] = channelBreakdown({ config, rows, slackImport: { partial: true } });
  assert.deepEqual(partial.counts, [null, null]);
  assert.equal(partial.total, null);
  const [complete] = channelBreakdown({ config, rows, slackImport: { partial: false } });
  assert.deepEqual(complete.counts, [0, 0]);
  assert.equal(complete.total, 0);
});
