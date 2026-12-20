import { invoke, isTauri } from "@tauri-apps/api/core";
import { pickPdf } from "./BookSources";
import { type FormEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChartNoAxesColumn, Check, History, Library, Plus, X } from "lucide-react";
import "./App.css";
import lily from "./assets/lily.svg";
import { addDays, clampPage, isoNow, targetWindow, todayKey } from "./lib/reading";
import { HomePage, BookDetail } from "./ReadingRoom";
import { LibraryPage, defaultFilters } from "./Library";
import { InsightsPage } from "./Insights";
import {
  BookForm,
  StartReadingForm,
  SidePanel,
  LogHistory,
  ProgressLogger,
  type BookFormState,
  type TargetFormState,
  type StartReadingFormState,
} from "./Panels";
import { loadLibrary, saveLibrary } from "./lib/storage";
import {
  emptyLibrary,
  type Book,
  type BookShelf,
  type LibraryData,
  type ReadingSession,
  type ReadingTarget,
} from "./types";

const destinations = [
  { key: "home", label: "Home", icon: BookOpen },
  { key: "library", label: "Library", icon: Library },
  { key: "insights", label: "Insights", icon: ChartNoAxesColumn },
] as const;
type Page = (typeof destinations)[number]["key"] | "book";
const unsortedCategory = "Unsorted";

const defaultBookForm = (): BookFormState => ({
  title: "",
  author: "",
  category: "",
  shelf: "active",
  coverImage: "",
  pdfPath: "",
  totalPages: "",
  currentPage: "0",
  targetKind: "pagesPerDay",
  pages: "25",
  days: "2",
  finishBy: addDays(todayKey(), 30),
});

const defaultStartReadingForm = (): StartReadingFormState => ({
  currentPage: "0",
  targetKind: "pagesPerDay",
  pages: "25",
  days: "2",
  finishBy: addDays(todayKey(), 30),
});

function App() {
  const [library, setLibrary] = useState<LibraryData>(emptyLibrary);
  const [isLoaded, setIsLoaded] = useState(false);
  const [canPersist, setCanPersist] = useState(false);
  const [saveState, setSaveState] = useState("Loading library");
  const [page, setPage] = useState<Page>("home");
  const [form, setForm] = useState<BookFormState>(defaultBookForm);
  const [formError, setFormError] = useState("");
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [isBookPanelOpen, setIsBookPanelOpen] = useState(false);
  const [isStartPanelOpen, setIsStartPanelOpen] = useState(false);
  const [isLogPanelOpen, setIsLogPanelOpen] = useState(false);
  const [isHistoryPanelOpen, setIsHistoryPanelOpen] = useState(false);
  const [startForm, setStartForm] = useState<StartReadingFormState>(defaultStartReadingForm);
  const [startError, setStartError] = useState("");
  const [selectedBookId, setSelectedBookId] = useState("");
  const [progressPage, setProgressPage] = useState("");
  const [progressError, setProgressError] = useState("");
  const [filters, setFilters] = useState(defaultFilters);
  const [origin, setOrigin] = useState<"home" | "library">("home");
  const [detailId, setDetailId] = useState("");
  const returnScroll = useRef<number | null>(null);
  const main = useRef<HTMLElement>(null);
  const [milestone, setMilestone] = useState("");

  useEffect(() => {
    let active = true;

    loadLibrary()
      .then((data) => {
        if (!active) {
          return;
        }

        setLibrary({
          books: (data.books ?? []).map(normalizeBook),
          sessions: data.sessions ?? [],
        });
        setCanPersist(true);
        setIsLoaded(true);
        setSaveState("Library loaded");
      })
      .catch((error: unknown) => {
        setCanPersist(false);
        setSaveState(error instanceof Error ? error.message : String(error));
        setIsLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoaded || !canPersist) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setSaveState("Saving");
      saveLibrary(library)
        .then(() => setSaveState("Saved locally"))
        .catch((error: unknown) =>
          setSaveState(error instanceof Error ? error.message : String(error)),
        );
    }, 160);

    return () => window.clearTimeout(timeout);
  }, [canPersist, isLoaded, library]);

  const categories = useMemo(() => categoriesFor(library.books), [library.books]);
  const sortedBooks = useMemo(() => sortBooks(library.books), [library.books]);
  const activeBooks = useMemo(() => sortedBooks.filter(isActiveBook), [sortedBooks]);
  const selectedBook = library.books.find((book) => book.id === selectedBookId);
  const selectedActiveBook = activeBooks.find((book) => book.id === selectedBookId);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }

    if (library.books.length === 0) {
      setSelectedBookId("");
      return;
    }

    if (!library.books.some((book) => book.id === selectedBookId)) {
      const nextBook =
        library.books.find(isActiveBook) ??
        library.books.find(isReadingListBook) ??
        library.books[0];
      setSelectedBookId(nextBook.id);
    }
  }, [isLoaded, library.books, selectedBookId]);

  useEffect(() => {
    setProgressPage(selectedActiveBook ? String(selectedActiveBook.currentPage) : "");
  }, [selectedActiveBook]);

  function openBook(bookId: string) {
    setSelectedBookId(bookId);
    returnScroll.current = window.scrollY;
    setDetailId(bookId);
    setOrigin(page === "library" ? "library" : "home");
    setPage("book");
  }

  function beginLogPages(bookId?: string) {
    const requestedBook = bookId ? activeBooks.find((book) => book.id === bookId) : undefined;

    if (requestedBook) {
      setSelectedBookId(requestedBook.id);
      setProgressPage(String(requestedBook.currentPage));
    } else if (!activeBooks.some((book) => book.id === selectedBookId)) {
      const firstActive = activeBooks[0];
      if (firstActive) {
        setSelectedBookId(firstActive.id);
        setProgressPage(String(firstActive.currentPage));
      }
    }

    setProgressError("");
    setIsLogPanelOpen(true);
  }

  async function choosePdfPath() {
    try {
      if (!isTauri()) {
        setFormError("PDF file picking is available in the desktop app.");
        return;
      }

      const selected = await pickPdf();

      if (typeof selected === "string") {
        updateForm("pdfPath", selected);
        setFormError("");
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : String(error));
    }
  }

  async function openPdf(book: Book) {
    if (!book.pdfPath) {
      return;
    }

    if (!isTauri()) {
      setMilestone("Opening PDFs is available in the desktop app.");
      return;
    }

    try {
      await invoke("open_pdf", { path: book.pdfPath });
      setMilestone(`Opened PDF for ${book.title}`);
    } catch (error) {
      setMilestone(error instanceof Error ? error.message : String(error));
    }
  }

  function updateForm(field: keyof BookFormState, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateStartForm(field: keyof StartReadingFormState, value: string) {
    setStartForm((current) => ({ ...current, [field]: value }));
  }

  function handleBookSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const title = form.title.trim();
    const author = form.author.trim();
    const category = normalizeCategory(form.category);
    const shelf = form.shelf;
    const totalPages = positiveInteger(form.totalPages);
    const currentPage =
      shelf === "readingList"
        ? 0
        : clampPage(Math.round(Number(form.currentPage) || 0), totalPages);
    const target = shelf === "readingList" ? defaultReadingTarget() : targetFromForm(form);

    if (!title || !author) {
      setFormError("Title and author are required.");
      return;
    }

    if (totalPages <= 0) {
      setFormError("Total pages must be a positive number.");
      return;
    }

    if (shelf === "active" && !target) {
      setFormError("Set a valid reading target.");
      return;
    }

    const now = isoNow();
    const coverImage = form.coverImage.trim() || null;
    const pdfPath = form.pdfPath.trim() || null;
    const resolvedTarget = target ?? defaultReadingTarget();

    if (editingBookId) {
      setLibrary((current) => ({
        ...current,
        books: current.books.map((book) =>
          book.id === editingBookId
            ? {
                ...book,
                title,
                author,
                category,
                shelf,
                coverImage,
                pdfPath,
                totalPages,
                currentPage,
                target: resolvedTarget,
                updatedAt: now,
                finishedAt:
                  shelf === "active" && currentPage >= totalPages ? (book.finishedAt ?? now) : null,
              }
            : book,
        ),
      }));
      setMilestone(shelf === "readingList" ? "Book moved to reading list" : "Book updated");
    } else {
      const book: Book = {
        id: createId(),
        title,
        author,
        category,
        shelf,
        coverImage,
        pdfPath,
        totalPages,
        currentPage,
        target: resolvedTarget,
        addedAt: now,
        updatedAt: now,
        finishedAt: shelf === "active" && currentPage >= totalPages ? now : null,
      };

      setLibrary((current) => ({
        ...current,
        books: [book, ...current.books],
      }));
      setSelectedBookId(book.id);
      if (page === "library") {
        setFilters({
          ...defaultFilters,
          view: filters.view,
          shelf: book.finishedAt ? "archive" : book.shelf,
        });
      }
      setMilestone(shelf === "readingList" ? "Book added to reading list" : "Book added");
    }

    setEditingBookId(null);
    setIsBookPanelOpen(false);
    setForm(defaultBookForm());
    setFormError("");
  }

  function beginAddBook() {
    setEditingBookId(null);
    setForm(defaultBookForm());
    setFormError("");
    setIsBookPanelOpen(true);
  }

  function beginEdit(book: Book) {
    setEditingBookId(book.id);
    setForm(formFromBook(book));
    setFormError("");
    setIsBookPanelOpen(true);
  }

  function beginStartReading(book: Book) {
    setSelectedBookId(book.id);
    setStartForm(startReadingFormFromBook(book));
    setStartError("");
    setIsStartPanelOpen(true);
  }

  function cancelStartReading() {
    setIsStartPanelOpen(false);
    setStartForm(defaultStartReadingForm());
    setStartError("");
  }

  function handleStartReadingSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedBook || !isReadingListBook(selectedBook)) {
      setStartError("Choose a book from the reading list first.");
      return;
    }

    const target = targetFromForm(startForm);
    if (!target) {
      setStartError("Set a valid reading target.");
      return;
    }

    const currentPage = clampPage(
      Math.round(Number(startForm.currentPage) || 0),
      selectedBook.totalPages,
    );
    const now = isoNow();

    setLibrary((current) => ({
      ...current,
      books: current.books.map((book) =>
        book.id === selectedBook.id
          ? {
              ...book,
              shelf: "active",
              currentPage,
              target,
              updatedAt: now,
              finishedAt: currentPage >= book.totalPages ? now : null,
            }
          : book,
      ),
    }));
    setFilters({ ...defaultFilters, view: filters.view });
    returnScroll.current = null;
    setIsStartPanelOpen(false);
    setStartForm(defaultStartReadingForm());
    setStartError("");
    setMilestone(`Started ${selectedBook.title}`);
  }

  function cancelEdit() {
    setEditingBookId(null);
    setIsBookPanelOpen(false);
    setForm(defaultBookForm());
    setFormError("");
  }

  function logProgress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedBook) {
      setProgressError("Choose a book first.");
      return;
    }

    if (!isActiveBook(selectedBook)) {
      setProgressError("Start this book before logging pages.");
      return;
    }

    if (selectedBook.finishedAt) {
      setProgressError("This book is already finished.");
      return;
    }

    const requestedPage = Math.round(Number(progressPage));
    if (!Number.isFinite(requestedPage)) {
      setProgressError("Enter a valid page number.");
      return;
    }

    const toPage = clampPage(requestedPage, selectedBook.totalPages);
    if (toPage < selectedBook.currentPage) {
      setProgressError("Progress entries cannot move backwards. Edit the book to correct a page.");
      return;
    }

    const pagesRead = toPage - selectedBook.currentPage;
    if (pagesRead === 0) {
      setProgressError("No new pages to record.");
      return;
    }

    const now = isoNow();
    const date = todayKey();
    const session: ReadingSession = {
      id: createId(),
      bookId: selectedBook.id,
      date,
      fromPage: selectedBook.currentPage,
      toPage,
      pagesRead,
      createdAt: now,
    };

    setLibrary((current) => {
      const nextSessions = [session, ...current.sessions];
      const nextBooks = current.books.map((book) =>
        book.id === selectedBook.id
          ? {
              ...book,
              currentPage: toPage,
              updatedAt: now,
              finishedAt: toPage >= book.totalPages ? (book.finishedAt ?? now) : null,
            }
          : book,
      );
      const nextBook = nextBooks.find((book) => book.id === selectedBook.id);

      if (nextBook?.finishedAt && !selectedBook.finishedAt) {
        setMilestone(`Finished ${nextBook.title}`);
      } else if (nextBook && targetWindow(nextBook, nextSessions).progress >= 1) {
        setMilestone(`Target reached for ${nextBook.title}`);
      } else {
        setMilestone(`${pagesRead} ${pagesRead === 1 ? "page" : "pages"} logged`);
      }

      return {
        books: nextBooks,
        sessions: nextSessions,
      };
    });

    setProgressError("");
    setIsLogPanelOpen(false);
  }

  function deleteLog(sessionId: string) {
    setLibrary((current) => {
      const deletedSession = current.sessions.find((session) => session.id === sessionId);
      if (!deletedSession) {
        return current;
      }

      const nextSessions = current.sessions.filter((session) => session.id !== sessionId);
      const now = isoNow();
      const nextBooks = current.books.map((book) => {
        if (book.id !== deletedSession.bookId) {
          return book;
        }

        return recalculateBookAfterLogDelete(book, deletedSession, nextSessions, now);
      });

      const affectedBook = nextBooks.find((book) => book.id === deletedSession.bookId);
      if (affectedBook) {
        setMilestone(`Deleted log for ${affectedBook.title}`);
      }

      return {
        books: nextBooks,
        sessions: nextSessions,
      };
    });
  }

  useEffect(() => {
    if (!milestone) return;
    const timeout = window.setTimeout(() => setMilestone(""), 3800);
    return () => window.clearTimeout(timeout);
  }, [milestone]);

  const detail = library.books.find((book) => book.id === detailId);
  const empty = !library.books.length;
  const history = () => setIsHistoryPanelOpen(true);

  useLayoutEffect(() => {
    const returning = page === origin && returnScroll.current !== null;
    window.scrollTo(0, returning ? returnScroll.current! : 0);
    const previous =
      returning && origin === "library"
        ? main.current?.querySelector<HTMLButtonElement>(`[data-book-id="${CSS.escape(detailId)}"]`)
        : null;
    (previous || main.current)?.focus({ preventScroll: true });
    if (page !== "book") returnScroll.current = null;
  }, [page, origin, detailId]);

  function navigate(next: Page) {
    setPage(next);
    if (next === page) window.scrollTo(0, 0);
  }

  return (
    <>
      <header className="masthead">
        <div className="wrap header-inner">
          <button className="wordmark" onClick={() => navigate("home")} aria-label="Lore home">
            <img src={lily} alt="" />
            Lore
          </button>
          <nav className="navigation" aria-label="Main">
            {destinations.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                aria-current={(page === "book" ? origin : page) === key ? "page" : undefined}
                onClick={() => navigate(key)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <div className="header-actions">
            <button
              className="icon-btn"
              onClick={history}
              aria-label="Reading history"
              title="Reading history"
            >
              <History />
            </button>
            {(!empty || page === "insights") && (
              <button className="btn add" disabled={!canPersist} onClick={beginAddBook}>
                <Plus />
                Add book
              </button>
            )}
          </div>
        </div>
      </header>
      <main ref={main} tabIndex={-1}>
        {!isLoaded || !canPersist ? (
          <div className="wrap load-state" role="status">
            {saveState}
          </div>
        ) : (
          <div className="page" key={page}>
            {page === "home" && (
              <HomePage
                books={sortedBooks}
                sessions={library.sessions}
                onOpen={openBook}
                onLog={beginLogPages}
                onAdd={beginAddBook}
                onHistory={history}
                onStart={beginStartReading}
                onLibrary={(shelf) => {
                  setFilters({ ...defaultFilters, view: filters.view, shelf });
                  navigate("library");
                }}
              />
            )}
            {page === "library" && (
              <div className="wrap">
                <LibraryPage
                  books={sortedBooks}
                  categories={categories}
                  filters={filters}
                  onFiltersChange={setFilters}
                  sessions={library.sessions}
                  onAddBook={beginAddBook}
                  onOpenBook={openBook}
                />
              </div>
            )}
            {page === "insights" && (
              <div className="wrap">
                <InsightsPage library={library} onHistory={history} />
              </div>
            )}
            {page === "book" && detail && (
              <BookDetail
                book={detail}
                sessions={library.sessions}
                origin={origin}
                onBack={() => navigate(origin)}
                onLog={beginLogPages}
                onEdit={beginEdit}
                onOpenPdf={openPdf}
                onStart={beginStartReading}
              />
            )}
            {!empty && (
              <footer className="wrap footer">
                <span>
                  {saveState === "Saved locally" && <Check />} {saveState}
                </span>
                <time>{new Date().toLocaleDateString(undefined, { dateStyle: "long" })}</time>
              </footer>
            )}
          </div>
        )}
        {canPersist && !["Saving", "Saved locally", "Library loaded"].includes(saveState) && (
          <p role="alert" className="notice failure">
            Could not save your library. {saveState}
          </p>
        )}
        {milestone && (
          <div className="notice" role="status">
            {milestone}
            <button className="icon-btn" aria-label="Dismiss" onClick={() => setMilestone("")}>
              <X />
            </button>
          </div>
        )}
        {isBookPanelOpen ? (
          <SidePanel onClose={cancelEdit}>
            <BookForm
              categories={categories}
              editingBookId={editingBookId}
              form={form}
              formError={formError}
              onCancelEdit={cancelEdit}
              onChoosePdf={choosePdfPath}
              onImport={(book) => {
                setForm((current) => ({ ...current, ...book }));
                setFormError("");
              }}
              onSubmit={handleBookSubmit}
              onUpdate={updateForm}
            />
          </SidePanel>
        ) : null}

        {isLogPanelOpen ? (
          <SidePanel onClose={() => setIsLogPanelOpen(false)}>
            <ProgressLogger
              activeBooks={activeBooks}
              progressError={progressError}
              progressPage={progressPage}
              selectedBook={selectedActiveBook}
              selectedBookId={selectedBookId}
              sessions={library.sessions}
              onLogProgress={logProgress}
              onProgressPageChange={setProgressPage}
              onSelectedBookChange={setSelectedBookId}
            />
          </SidePanel>
        ) : null}

        {isStartPanelOpen ? (
          <SidePanel onClose={cancelStartReading}>
            <StartReadingForm
              book={selectedBook}
              form={startForm}
              formError={startError}
              onCancel={cancelStartReading}
              onSubmit={handleStartReadingSubmit}
              onUpdate={updateStartForm}
            />
          </SidePanel>
        ) : null}

        {isHistoryPanelOpen ? (
          <SidePanel onClose={() => setIsHistoryPanelOpen(false)}>
            <LogHistory books={library.books} sessions={library.sessions} onDeleteLog={deleteLog} />
          </SidePanel>
        ) : null}
      </main>
    </>
  );
}

function createId(): string {
  return crypto.randomUUID();
}

function positiveInteger(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(1, Math.round(parsed)) : 0;
}

function targetFromForm(form: TargetFormState): ReadingTarget | null {
  const pages = positiveInteger(form.pages);

  if (form.targetKind === "deadline") {
    return form.finishBy ? { kind: "deadline", finishBy: form.finishBy } : null;
  }

  if (pages <= 0) {
    return null;
  }

  if (form.targetKind === "pagesEveryDays") {
    const days = positiveInteger(form.days);
    return days > 0 ? { kind: "pagesEveryDays", pages, days } : null;
  }

  if (form.targetKind === "pagesPerWeek") {
    return { kind: "pagesPerWeek", pages };
  }

  return { kind: "pagesPerDay", pages };
}

function defaultReadingTarget(): ReadingTarget {
  return { kind: "pagesPerDay", pages: 25 };
}

function startReadingFormFromBook(book: Book): StartReadingFormState {
  const base = defaultStartReadingForm();

  switch (book.target.kind) {
    case "pagesPerDay":
      base.pages = String(book.target.pages);
      break;
    case "pagesEveryDays":
      base.pages = String(book.target.pages);
      base.days = String(book.target.days);
      break;
    case "pagesPerWeek":
      base.pages = String(book.target.pages);
      break;
    case "deadline":
      base.finishBy = book.target.finishBy;
      break;
  }

  return {
    ...base,
    currentPage: String(book.currentPage),
    targetKind: book.target.kind,
  };
}

function formFromBook(book: Book): BookFormState {
  const base = defaultBookForm();

  switch (book.target.kind) {
    case "pagesPerDay":
      base.pages = String(book.target.pages);
      break;
    case "pagesEveryDays":
      base.pages = String(book.target.pages);
      base.days = String(book.target.days);
      break;
    case "pagesPerWeek":
      base.pages = String(book.target.pages);
      break;
    case "deadline":
      base.finishBy = book.target.finishBy;
      break;
  }

  return {
    ...base,
    title: book.title,
    author: book.author,
    category: book.category,
    shelf: book.shelf,
    coverImage: book.coverImage ?? "",
    pdfPath: book.pdfPath ?? "",
    totalPages: String(book.totalPages),
    currentPage: String(book.currentPage),
    targetKind: book.target.kind,
  };
}

function normalizeBook(book: Book): Book {
  const shelf = book.finishedAt ? "active" : normalizeShelf(book.shelf);

  return {
    ...book,
    category: normalizeCategory(book.category),
    shelf,
    pdfPath: book.pdfPath ?? null,
  };
}

function normalizeShelf(value: BookShelf | undefined): BookShelf {
  return value === "readingList" ? "readingList" : "active";
}

function isReadingListBook(book: Book): boolean {
  return !book.finishedAt && book.shelf === "readingList";
}

function isActiveBook(book: Book): boolean {
  return !book.finishedAt && book.shelf !== "readingList";
}

function normalizeCategory(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed || unsortedCategory;
}

function categoriesFor(books: Book[]): string[] {
  return Array.from(new Set(books.map((book) => normalizeCategory(book.category)))).sort((a, b) =>
    a.localeCompare(b),
  );
}

function sortBooks(books: Book[]): Book[] {
  return [...books].sort((a, b) => {
    if (a.finishedAt && !b.finishedAt) {
      return 1;
    }
    if (!a.finishedAt && b.finishedAt) {
      return -1;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

function recalculateBookAfterLogDelete(
  book: Book,
  deletedSession: ReadingSession,
  remainingSessions: ReadingSession[],
  updatedAt: string,
): Book {
  const bookSessions = remainingSessions
    .filter((session) => session.bookId === book.id)
    .sort(compareSessionsAscending);
  const latestSession = bookSessions[bookSessions.length - 1];
  const nextPage = latestSession
    ? latestSession.toPage
    : Math.min(book.totalPages, deletedSession.fromPage);
  const completionSession = bookSessions.find((session) => session.toPage >= book.totalPages);

  return {
    ...book,
    currentPage: nextPage,
    updatedAt,
    finishedAt:
      nextPage >= book.totalPages ? (completionSession?.createdAt ?? book.finishedAt) : null,
  };
}

function compareSessionsAscending(a: ReadingSession, b: ReadingSession): number {
  const created = a.createdAt.localeCompare(b.createdAt);
  if (created !== 0) {
    return created;
  }

  return a.date.localeCompare(b.date);
}

export default App;
