export function DestinationFields({
  form,
  patch,
  destinations,
  destinationError,
  loading,
  loadDestinations,
  disabled,
  newBook,
  setNewBook,
}) {
  return (
    <div className="destination-fields">
      <label className="check-row compact">
        <input
          type="checkbox"
          checked={newBook}
          onChange={(event) => {
            setNewBook(event.target.checked);
            patch({ bookId: undefined, chapterId: undefined, bookName: undefined });
          }}
        />
        Указать книгу по имени
      </label>
      {newBook ? (
        <label className="stack-label">
          Название книги
          <input
            value={form.bookName || ""}
            placeholder="Например, база знаний команды"
            onChange={(event) => patch({ bookName: event.target.value })}
          />
        </label>
      ) : (
        <>
          <label className="stack-label">
            Книга
            <select
              value={form.bookId || ""}
              onChange={(event) =>
                patch({ bookId: Number(event.target.value) || undefined, chapterId: undefined })
              }
            >
              <option value="">{loading ? "Загружаем книги…" : "Выберите книгу"}</option>
              {destinations?.books.map((book) => (
                <option key={book.id} value={book.id}>
                  {book.name}
                </option>
              ))}
            </select>
          </label>
          <label className="stack-label">
            Глава <span className="muted">необязательно</span>
            <select
              value={form.chapterId || ""}
              disabled={!form.bookId || disabled}
              onChange={(event) => patch({ chapterId: Number(event.target.value) || undefined })}
            >
              <option value="">Без главы</option>
              {destinations?.chapters
                .filter((chapter) => chapter.bookId === form.bookId)
                .map((chapter) => (
                  <option key={chapter.id} value={chapter.id}>
                    {chapter.name}
                  </option>
                ))}
            </select>
          </label>
        </>
      )}
      {destinationError && <p className="inline-error">{destinationError}</p>}
      {!newBook && (
        <button
          type="button"
          className="text-button"
          onClick={loadDestinations}
          disabled={loading || disabled}
        >
          Обновить список книг
        </button>
      )}
      <p className="help">
        Каждый запуск создаёт новые страницы. Связи между ними автоматически не переписываются.
      </p>
      {newBook && (
        <p className="help">
          Если книга с таким именем уже есть, страницы попадут в неё. Иначе будет создана новая
          книга.
        </p>
      )}
    </div>
  );
}
