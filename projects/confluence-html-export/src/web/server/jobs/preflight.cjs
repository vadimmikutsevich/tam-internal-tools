const { prepareSyncPlan } = require("../../../workflows/sync/prepare-plan.cjs");

async function checkDestination(input, context) {
  const books = await context.bookstack.listBooks();
  if (input.bookId && !books.some((book) => book.id === input.bookId))
    throw new Error("Выбранная книга недоступна");
  if (input.chapterId) {
    const chapters = await context.bookstack.listChapters();
    const chapter = chapters.find((item) => item.id === input.chapterId);
    if (!chapter || (input.bookId && chapter.book_id !== input.bookId))
      throw new Error("Выбранная глава недоступна в этой книге");
  }
}

async function preflight(input, context) {
  const documents = [];
  const warnings = [];
  for (const root of context.roots) {
    const page = await context.confluence.getFullById(root.id);
    if (!page.html?.trim()) throw new Error(`Документ ${root.id} вернул пустой HTML`);
    documents.push({ id: root.id, title: page.title });
  }
  if (input.mode === "sync") {
    const plan = await prepareSyncPlan(documents, context, (message) => warnings.push(message));
    for (const page of documents)
      if (!plan.targets.has(String(page.id))) {
        warnings.push(
          `«${page.title}»: нет соответствия в bookstack-config.yml, страница будет пропущена`,
        );
      }
  }

  if (input.mode === "import") await checkDestination(input, context);
  if (input.recursive)
    warnings.push(
      "Связанные страницы будут обнаруживаться во время запуска. Сейчас проверены только исходные документы.",
    );
  if (input.mode !== "export")
    warnings.push(
      "Проверка подтверждает чтение API. Право записи окончательно проверяется при сохранении страницы.",
    );

  return { documents, warnings };
}

module.exports = { preflight };
