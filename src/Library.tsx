import { Grid2X2, List, Search } from "lucide-react";
import { useMemo } from "react";
import { BookCover } from "./BookCover";
import { targetLabel, targetWindow } from "./lib/reading";
import type { Book, ReadingSession } from "./types";
import "./Library.css";

export type LibraryFilters = {
  shelf: "all" | "active" | "readingList" | "archive";
  category: string;
  query: string;
  view: "grid" | "list";
  sort: "recent" | "title" | "author";
};

export const defaultFilters: LibraryFilters = {
  shelf: "all",
  category: "",
  query: "",
  view: "grid",
  sort: "recent",
};

function shelfOf(book: Book): Exclude<LibraryFilters["shelf"], "all"> {
  return book.finishedAt ? "archive" : book.shelf === "readingList" ? "readingList" : "active";
}

export function LibraryPage({
  books,
  categories,
  sessions,
  filters,
  onFiltersChange,
  onAddBook,
  onOpenBook,
}: {
  books: Book[];
  categories: string[];
  sessions: ReadingSession[];
  filters: LibraryFilters;
  onFiltersChange: (filters: LibraryFilters) => void;
  onAddBook: () => void;
  onOpenBook: (bookId: string) => void;
}) {
  const set = (next: Partial<LibraryFilters>) => onFiltersChange({ ...filters, ...next });
  const shelves: { value: LibraryFilters["shelf"]; label: string; count: number }[] = [
    { value: "all", label: "All books", count: books.length },
    {
      value: "active",
      label: "Reading",
      count: books.filter((b) => shelfOf(b) === "active").length,
    },
    {
      value: "readingList",
      label: "Reading list",
      count: books.filter((b) => shelfOf(b) === "readingList").length,
    },
    {
      value: "archive",
      label: "Archive",
      count: books.filter((b) => shelfOf(b) === "archive").length,
    },
  ];
  const visible = useMemo(() => {
    const query = filters.query.trim().toLocaleLowerCase();
    return books
      .filter(
        (book) =>
          (filters.shelf === "all" || shelfOf(book) === filters.shelf) &&
          (filters.category === "" || book.category === filters.category) &&
          (!query ||
            `${book.title} ${book.author} ${book.category}`.toLocaleLowerCase().includes(query)),
      )
      .sort((a, b) =>
        filters.sort === "title"
          ? a.title.localeCompare(b.title)
          : filters.sort === "author"
            ? a.author.localeCompare(b.author)
            : b.updatedAt.localeCompare(a.updatedAt),
      );
  }, [books, filters]);

  if (!books.length)
    return (
      <section className="library-page" aria-labelledby="library-heading">
        <h1 id="library-heading">Library</h1>
        <div className="library-empty">
          <h2>No books yet</h2>
          <p>Add a book to read now or save for later.</p>
          <button className="btn primary" type="button" onClick={onAddBook}>
            Add book
          </button>
        </div>
      </section>
    );

  const filtered = Boolean(filters.category || filters.query.trim());
  return (
    <section className="library-page" aria-labelledby="library-heading">
      <header className="library-heading">
        <h1 id="library-heading">Library</h1>
      </header>
      <nav className="library-shelves" aria-label="Library shelves">
        {shelves.map((shelf) => (
          <button
            key={shelf.value}
            type="button"
            className={filters.shelf === shelf.value ? "selected" : ""}
            aria-current={filters.shelf === shelf.value ? "page" : undefined}
            onClick={() => set({ shelf: shelf.value })}
          >
            {shelf.label}
            <span>{shelf.count}</span>
          </button>
        ))}
      </nav>
      <div className="library-tools">
        <label className="library-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search books</span>
          <input
            type="search"
            placeholder="Search books"
            value={filters.query}
            onChange={(e) => set({ query: e.currentTarget.value })}
          />
        </label>
        <label className="library-select">
          <span className="sr-only">Category</span>
          <select
            value={filters.category}
            onChange={(e) => set({ category: e.currentTarget.value })}
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
        <label className="library-select">
          <span className="sr-only">Sort books</span>
          <select
            value={filters.sort}
            onChange={(e) => set({ sort: e.currentTarget.value as LibraryFilters["sort"] })}
          >
            <option value="recent">Recent</option>
            <option value="title">Title</option>
            <option value="author">Author</option>
          </select>
        </label>
        <div className="library-views" role="group" aria-label="Book display">
          <button
            className={filters.view === "grid" ? "selected" : ""}
            type="button"
            aria-label="Grid view"
            aria-pressed={filters.view === "grid"}
            onClick={() => set({ view: "grid" })}
          >
            <Grid2X2 size={18} />
          </button>
          <button
            className={filters.view === "list" ? "selected" : ""}
            type="button"
            aria-label="List view"
            aria-pressed={filters.view === "list"}
            onClick={() => set({ view: "list" })}
          >
            <List size={18} />
          </button>
        </div>
      </div>
      <div className={`library-results ${filtered ? "" : "sr-only"}`} aria-live="polite">
        {visible.length} {visible.length === 1 ? "book" : "books"}
      </div>
      {visible.length ? (
        <div className={`library-books ${filters.view}`}>
          {visible.map((book) => {
            const shelf = shelfOf(book);
            const target =
              filters.view === "list" && shelf === "active" ? targetWindow(book, sessions) : null;
            const percent = Math.round(
              Math.min(1, Math.max(0, book.currentPage / Math.max(1, book.totalPages))) * 100,
            );
            const date = book.finishedAt || book.addedAt;
            const dateLabel = new Date(date).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
            });
            return (
              <button
                key={book.id}
                data-book-id={book.id}
                type="button"
                className="library-book"
                onClick={() => onOpenBook(book.id)}
              >
                <span className="library-cover">
                  <BookCover book={book} />
                </span>
                <span className="library-book-info">
                  <span className="library-book-title">{book.title}</span>
                  <span className="library-book-author">{book.author}</span>
                  <span className="library-book-status">
                    {shelf === "archive"
                      ? "Finished"
                      : shelf === "readingList"
                        ? "Reading list"
                        : `${book.currentPage} / ${book.totalPages} pages`}
                  </span>
                  {shelf !== "readingList" && (
                    <span
                      className="library-progress"
                      role="progressbar"
                      aria-label="Book progress"
                      aria-valuenow={percent}
                    >
                      <span style={{ width: `${percent}%` }} />
                    </span>
                  )}
                  <span className="library-list-details">
                    {shelf === "active" && `${percent}% · `}
                    {book.category} · {book.finishedAt ? "Finished" : "Added"} {dateLabel}
                  </span>
                  {target && (
                    <span className="library-book-target">
                      {target.pagesRead} / {target.targetPages} pages · {targetLabel(book)}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="library-empty">
          <h2>{books.length ? "No books found" : "No books yet"}</h2>
          <p>
            {books.length
              ? "Try a different search or filter."
              : "Add a book to read now or save for later."}
          </p>
          <button
            className="btn quiet"
            type="button"
            onClick={() => set({ shelf: "all", category: "", query: "" })}
          >
            Clear filters
          </button>
        </div>
      )}
    </section>
  );
}
