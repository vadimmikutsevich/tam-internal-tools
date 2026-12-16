export function unique(rows, key) {
  if (rows.every((r) => !r[key])) return null;
  const result = new Map();
  for (const row of rows)
    for (const item of row[key] ?? []) {
      if (!result.has(item.key) || item.date < result.get(item.key).date)
        result.set(item.key, item);
    }
  return [...result.values()];
}

export function channelBreakdown({ config, rows, slackImport }) {
  const team = unique(rows, "slack");
  function count(items, channel) {
    if (!items) return null;
    const n = items.filter((item) => item.channel === channel).length;
    return slackImport?.partial && n === 0 ? null : n;
  }
  return config.channels.map(({ name, type }) => ({
    name,
    type,
    counts: rows.map((row) => count(row.slack, name)),
    total: count(team, name),
  }));
}

export function detailItems(rows, { key, i, channel }) {
  const items = i === undefined ? unique(rows, key) : rows[i][key];
  return (items ?? [])
    .filter((item) => !channel || item.channel === channel)
    .sort((a, b) => b.date.localeCompare(a.date));
}
