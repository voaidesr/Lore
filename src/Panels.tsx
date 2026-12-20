import { isTauri } from "@tauri-apps/api/core";
import { confirm } from "@tauri-apps/plugin-dialog";
import { useEffect, useRef, useMemo, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { BookPanel } from "./BookSources";
import { BookCover } from "./BookCover";
import type { BookResult } from "./lib/bookSearch";
import { targetWindow } from "./lib/reading";
import type { Book, BookShelf, ReadingSession, ReadingTarget } from "./types";
import "./Panels.css";

type TargetKind = ReadingTarget["kind"];
export type BookFormState = {
  title: string;
  author: string;
  category: string;
  shelf: BookShelf;
  coverImage: string;
  pdfPath: string;
  totalPages: string;
  currentPage: string;
  targetKind: TargetKind;
  pages: string;
  days: string;
  finishBy: string;
};
export type TargetFormState = Pick<BookFormState, "targetKind" | "pages" | "days" | "finishBy">;
export type StartReadingFormState = TargetFormState & { currentPage: string };

export function SidePanel({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.showModal();
    const first = dialog.querySelector<HTMLInputElement>("input");
    first?.focus();
    first?.select();
    return () => {
      dialog.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="panel-dialog"
      aria-labelledby="panel-heading"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="panel-inner">
        <button
          className="icon-btn panel-close"
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={18} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
function Field({
  label,
  value,
  onChange,
  type = "text",
  min,
  required = type !== "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  min?: number;
  required?: boolean;
}) {
  return (
    <label className="panel-field">
      <span>{label}</span>
      <input
        required={required}
        type={type}
        min={min}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </label>
  );
}
function TargetFields({
  form,
  onUpdate,
}: {
  form: TargetFormState;
  onUpdate: (field: keyof TargetFormState, value: string) => void;
}) {
  return (
    <>
      <label className="panel-field">
        <span>Reading target</span>
        <select
          value={form.targetKind}
          onChange={(e) => onUpdate("targetKind", e.currentTarget.value)}
        >
          <option value="pagesPerDay">Pages per day</option>
          <option value="pagesEveryDays">Pages every N days</option>
          <option value="pagesPerWeek">Pages per week</option>
          <option value="deadline">Finish by a date</option>
        </select>
      </label>
      {form.targetKind === "deadline" ? (
        <Field
          label="Finish by"
          type="date"
          value={form.finishBy}
          onChange={(v) => onUpdate("finishBy", v)}
        />
      ) : (
        <div className="panel-row">
          <Field
            label="Pages"
            type="number"
            min={1}
            value={form.pages}
            onChange={(v) => onUpdate("pages", v)}
          />
          {form.targetKind === "pagesEveryDays" && (
            <Field
              label="Days per goal"
              type="number"
              min={1}
              value={form.days}
              onChange={(v) => onUpdate("days", v)}
            />
          )}
        </div>
      )}
    </>
  );
}

async function confirmDeletion(message: string) {
  return isTauri()
    ? confirm(message, { kind: "warning", okLabel: "Delete", cancelLabel: "Cancel" })
    : window.confirm(message);
}

export function BookForm({
  categories,
  editingBook,
  onDeleteBook,
  form,
  formError,
  onCancelEdit,
  onChoosePdf,
  onImport,
  onSubmit,
  onUpdate,
}: {
  categories: string[];
  editingBook: Book | undefined;
  onDeleteBook: (bookId: string) => void;
  form: BookFormState;
  formError: string;
  onCancelEdit: () => void;
  onChoosePdf: () => void;
  onImport: (book: BookResult & { pdfPath: string }) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onUpdate: (field: keyof BookFormState, value: string) => void;
}) {
  return (
    <BookPanel onImport={editingBook ? undefined : onImport}>
      <form className="panel-form" onSubmit={onSubmit}>
        <div className="book-authorship">
          {form.coverImage && (
            <div className="cover-preview">
              <BookCover book={form} standalone />
              <button
                type="button"
                aria-label="Remove cover"
                title="Remove cover"
                onClick={() => onUpdate("coverImage", "")}
              >
                <X />
              </button>
            </div>
          )}
          <Field required label="Title" value={form.title} onChange={(v) => onUpdate("title", v)} />
          <Field
            required
            label="Author"
            value={form.author}
            onChange={(v) => onUpdate("author", v)}
          />
        </div>
        <label className="panel-field">
          <span>Shelf</span>
          <select value={form.shelf} onChange={(e) => onUpdate("shelf", e.currentTarget.value)}>
            <option value="active">Currently reading</option>
            <option value="readingList">Reading list</option>
          </select>
        </label>
        <div className="panel-row">
          <Field
            label="Total pages"
            type="number"
            min={1}
            value={form.totalPages}
            onChange={(v) => onUpdate("totalPages", v)}
          />
          {form.shelf === "active" && (
            <Field
              label="Current page"
              type="number"
              min={0}
              value={form.currentPage}
              onChange={(v) => onUpdate("currentPage", v)}
            />
          )}
        </div>
        {form.shelf === "active" && (
          <div className="book-target">
            <TargetFields form={form} onUpdate={onUpdate} />
          </div>
        )}
        <details className="panel-details" open={Boolean(editingBook)}>
          <summary>Category, cover and PDF</summary>
          <div className="panel-form">
            <label className="panel-field">
              <span>Category</span>
              <input
                list="panel-categories"
                value={form.category}
                onChange={(e) => onUpdate("category", e.currentTarget.value)}
              />
              <datalist id="panel-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <Field
              label={
                form.coverImage.startsWith("data:")
                  ? "Replace cover with URL or path"
                  : "Cover URL or local path"
              }
              value={form.coverImage.startsWith("data:") ? "" : form.coverImage}
              onChange={(v) => onUpdate("coverImage", v)}
            />
            <Field label="PDF path" value={form.pdfPath} onChange={(v) => onUpdate("pdfPath", v)} />
            <div className="panel-actions">
              <button className="btn quiet" type="button" onClick={onChoosePdf}>
                Find PDF
              </button>
              {form.pdfPath && (
                <button className="btn quiet" type="button" onClick={() => onUpdate("pdfPath", "")}>
                  Clear PDF
                </button>
              )}
            </div>
          </div>
        </details>
        {formError && (
          <p className="panel-error" role="alert">
            {formError}
          </p>
        )}
        <div className="panel-actions">
          <button className="btn primary" type="submit">
            {editingBook
              ? "Save book"
              : form.shelf === "readingList"
                ? "Add to reading list"
                : "Add book"}
          </button>
          {editingBook && (
            <>
              <button className="btn quiet" type="button" onClick={onCancelEdit}>
                Cancel
              </button>
              <button
                className="btn quiet delete-book"
                type="button"
                onClick={async () => {
                  const message = `Delete “${editingBook.title}” and its reading history?`;
                  const note = editingBook.pdfPath ? " The PDF will stay on disk." : "";
                  if (await confirmDeletion(`${message}\n\nThis cannot be undone.${note}`)) {
                    onDeleteBook(editingBook.id);
                  }
                }}
              >
                Delete book
              </button>
            </>
          )}
        </div>
      </form>
    </BookPanel>
  );
}
export function StartReadingForm({
  book,
  form,
  formError,
  onCancel,
  onSubmit,
  onUpdate,
}: {
  book: Book | undefined;
  form: StartReadingFormState;
  formError: string;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onUpdate: (field: keyof StartReadingFormState, value: string) => void;
}) {
  return (
    <section className="panel-content">
      <h2 id="panel-heading">Start reading</h2>
      {book && <p className="panel-subtitle">{book.title}</p>}
      <form className="panel-form" onSubmit={onSubmit}>
        <Field
          label="Current page"
          min={0}
          type="number"
          value={form.currentPage}
          onChange={(v) => onUpdate("currentPage", v)}
        />
        <TargetFields form={form} onUpdate={onUpdate} />
        {formError && (
          <p className="panel-error" role="alert">
            {formError}
          </p>
        )}
        <div className="panel-actions">
          <button className="btn primary" type="submit">
            Start reading
          </button>
          <button className="btn quiet" type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
export function ProgressLogger({
  activeBooks,
  progressError,
  progressPage,
  selectedBook,
  selectedBookId,
  sessions,
  onLogProgress,
  onProgressPageChange,
  onSelectedBookChange,
}: {
  activeBooks: Book[];
  progressError: string;
  progressPage: string;
  selectedBook: Book | undefined;
  selectedBookId: string;
  sessions: ReadingSession[];
  onLogProgress: (event: FormEvent<HTMLFormElement>) => void;
  onProgressPageChange: (value: string) => void;
  onSelectedBookChange: (value: string) => void;
}) {
  const target = selectedBook ? targetWindow(selectedBook, sessions) : null;
  const pages = selectedBook
    ? Math.max(0, Number(progressPage || 0) - selectedBook.currentPage)
    : 0;
  return (
    <form className="panel-content panel-form" onSubmit={onLogProgress}>
      <h2 id="panel-heading">Log pages</h2>
      {activeBooks.length ? (
        <label className="panel-field">
          <span>Book</span>
          <select
            value={selectedBookId}
            onChange={(e) => onSelectedBookChange(e.currentTarget.value)}
          >
            <option value="" disabled>
              Choose a book
            </option>
            {activeBooks.map((book) => (
              <option key={book.id} value={book.id}>
                {book.title} — {book.author}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="panel-subtitle">Start reading a book to log pages.</p>
      )}
      <label className="panel-field">
        <span>Page reached</span>
        <input
          required
          type="number"
          min={selectedBook?.currentPage ?? 0}
          max={selectedBook?.totalPages ?? undefined}
          value={progressPage}
          onChange={(e) => onProgressPageChange(e.currentTarget.value)}
        />
      </label>
      <p className="panel-subtitle" aria-live="polite">
        {selectedBook?.finishedAt ? (
          "Finished. Edit the book if you need to adjust the record."
        ) : selectedBook && target ? (
          <>
            {pages > 0 && (
              <span>
                {pages} {pages === 1 ? "page" : "pages"} this session ·{" "}
              </span>
            )}{" "}
            {target.windowLabel} · {target.pagesRead} of {target.targetPages} pages logged
          </>
        ) : (
          "Choose a book to begin."
        )}
      </p>
      {progressError && (
        <p className="panel-error" role="alert">
          {progressError}
        </p>
      )}
      <button className="btn primary" disabled={!selectedBook} type="submit">
        Log pages
      </button>
    </form>
  );
}
export function LogHistory({
  books,
  sessions,
  onDeleteLog,
}: {
  books: Book[];
  sessions: ReadingSession[];
  onDeleteLog: (sessionId: string) => void;
}) {
  const bookById = useMemo(() => new Map(books.map((book) => [book.id, book])), [books]);
  const sorted = useMemo(
    () =>
      [...sessions].sort(
        (a, b) => b.createdAt.localeCompare(a.createdAt) || b.date.localeCompare(a.date),
      ),
    [sessions],
  );
  return (
    <section className="panel-content">
      <h2 id="panel-heading">Reading logs</h2>
      <p className="panel-subtitle">Deleting a log updates your place in the book.</p>
      {sorted.length ? (
        <div className="panel-history">
          {sorted.map((session) => {
            const book = bookById.get(session.bookId);
            return (
              <article key={session.id}>
                <div>
                  <h3>{book?.title ?? "Deleted book"}</h3>
                  <p>
                    {new Date(session.createdAt).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    · pages {session.fromPage} to {session.toPage}
                  </p>
                  <p>{book?.author ?? session.date}</p>
                </div>
                <div className="panel-history-action">
                  <span>
                    {session.pagesRead} {session.pagesRead === 1 ? "page" : "pages"}
                  </span>
                  <button
                    type="button"
                    className="btn quiet"
                    aria-label={`Delete log for ${book?.title ?? "deleted book"}`}
                    onClick={async () => {
                      const label = book
                        ? `${book.title}: ${session.pagesRead} pages`
                        : `${session.pagesRead} pages`;
                      if (await confirmDeletion(`Delete this log?\n\n${label}`))
                        onDeleteLog(session.id);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="panel-subtitle">No reading logs yet.</p>
      )}
    </section>
  );
}
