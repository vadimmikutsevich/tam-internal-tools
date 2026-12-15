// Нормализуем только ключи поиска. Заголовки и URL сохраняем как есть.
function normalizeLookupKey(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

module.exports = { normalizeLookupKey };
