import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  ChevronRight,
  FileText,
  PenLine,
  Plus,
} from "lucide-react";
import { BookCover } from "./BookCover";
import { BookInsights } from "./Insights";
import { bookProgress, targetLabel, targetWindow } from "./lib/reading";
import type { Book, ReadingSession } from "./types";
import type { LibraryFilters } from "./Library";
import "./ReadingRoom.css";

type Actions = {
  onLog: (id: string) => void;
  onStart: (book: Book) => void;
};
type HomeProps = Actions & {
  books: Book[];
  sessions: ReadingSession[];
  onAdd: () => void;
  onOpen: (id: string) => void;
  onLibrary: (shelf: LibraryFilters["shelf"]) => void;
  onHistory: () => void;
};

function readableDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function HomePage({
  books,
  sessions,
  onOpen,
  onAdd,
  onHistory,
  onLibrary,
  onLog,
  onStart,
}: HomeProps) {
  if (!books.length)
    return (
      <section className="opening painting">
        <div className="wrap">
          <time>
            {new Date().toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </time>
          <h1>Your reading room</h1>
          <p>Keep your place, set a reading goal, or save a book for later.</p>
          <button className="btn primary" onClick={onAdd}>
            <Plus />
            Add your first book
          </button>
        </div>
        <div className="wrap art-credit">Claude Monet · Water Lilies, 1906</div>
      </section>
    );

  const reading = books.filter((b) => !b.finishedAt && b.shelf === "active");
  const waiting = books.filter((b) => b.shelf === "readingList");
  const featured = reading[0] ?? waiting[0] ?? books[0];
  const shelf = [...reading, ...waiting, ...books.filter((b) => b.finishedAt)]
    .filter((b) => b !== featured)
    .slice(0, 6);
  const recent = [...sessions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const goals = reading
    .map((book) => {
      const goal = targetWindow(book, sessions);
      return { book, goal, remaining: Math.max(0, goal.targetPages - goal.pagesRead) };
    })
    .sort((a, b) => b.remaining - a.remaining)
    .slice(0, 5);

  return (
    <>
      <Spotlight book={featured} onOpen={onOpen} onLog={onLog} onStart={onStart} />
      <div className="wrap room">
        {!!shelf.length && (
          <section>
            <div className="section-heading">
              <h2>On your shelf</h2>
              <button className="text-link" onClick={() => onLibrary("all")}>
                View library <ArrowRight />
              </button>
            </div>
            <div className="shelf">
              {shelf.map((book) => (
                <button className="volume" key={book.id} onClick={() => onOpen(book.id)}>
                  <BookCover book={book} />
                  <span className="volume-title">{book.title}</span>
                  <span>{book.author}</span>
                  <span className="volume-state">
                    {book.finishedAt
                      ? "Finished"
                      : book.shelf === "readingList"
                        ? "Reading list"
                        : `${Math.round(bookProgress(book) * 100)}% read`}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
        {(goals.length > 0 || recent.length > 0) && (
          <div className="room-columns">
            {!!goals.length && (
              <section>
                <div className="section-heading">
                  <h2>Reading goals</h2>
                </div>
                {goals.map(({ book, goal, remaining }) => (
                  <button
                    key={book.id}
                    className="entry"
                    onClick={() => onLog(book.id)}
                    title={`Log pages for ${book.title}`}
                  >
                    <span>
                      <span className="entry-title">{book.title}</span>
                      {goal.windowLabel} · {goal.pagesRead} of {goal.targetPages} pages
                    </span>
                    <span className="goal-amount">
                      {remaining ? `${remaining} left` : "Goal met"}
                      <span className="track">
                        <span style={{ width: goal.progress * 100 + "%" }} />
                      </span>
                    </span>
                    <PenLine />
                    <span className="sr-only">Log pages</span>
                  </button>
                ))}
              </section>
            )}
            {!!recent.length && (
              <section>
                <div className="section-heading">
                  <h2>Recent activity</h2>
                  <button className="text-link" onClick={onHistory}>
                    History <ArrowRight />
                  </button>
                </div>
                {recent.map((log) => {
                  const book = books.find((b) => b.id === log.bookId);
                  return (
                    <button
                      key={log.id}
                      className="entry"
                      disabled={!book}
                      onClick={() => onOpen(log.bookId)}
                    >
                      <span>
                        <span className="entry-title">{book?.title ?? "Deleted book"}</span>
                        {readableDate(log.createdAt)}
                      </span>
                      <span>
                        {log.pagesRead} {log.pagesRead === 1 ? "page" : "pages"}
                      </span>
                      <ChevronRight />
                    </button>
                  );
                })}
              </section>
            )}
          </div>
        )}
      </div>
    </>
  );
}

type SpotlightProps = Actions & {
  book: Book;
  onOpen?: (id: string) => void;
  onEdit?: (book: Book) => void;
  onOpenPdf?: (book: Book) => void;
};
function Spotlight({ book, onLog, onStart, onOpen, onEdit, onOpenPdf }: SpotlightProps) {
  const queued = book.shelf === "readingList";
  const progress = Math.round(bookProgress(book) * 100);
  const status = book.finishedAt ? "Finished" : queued ? "Reading list" : "Currently reading";
  return (
    <section className={`spotlight painting ${onOpen ? "" : "detail-art"}`}>
      <div className="wrap feature">
        {onOpen ? (
          <button
            className="feature-cover"
            onClick={() => onOpen(book.id)}
            title={`Open ${book.title}`}
          >
            <BookCover book={book} standalone />
          </button>
        ) : (
          <div className="feature-cover">
            <BookCover book={book} />
          </div>
        )}
        <div className="feature-copy">
          <p className="status">
            <Bookmark />
            {status}
            {!onOpen && book.category !== "Unsorted" && <span>· {book.category}</span>}
          </p>
          <h1 className={book.title.length > 32 ? "long-title" : ""}>{book.title}</h1>
          <p className="byline">{book.author}</p>
        </div>
        <div className="feature-controls">
          {queued || book.finishedAt ? (
            <p>
              {book.totalPages} pages ·{" "}
              {book.finishedAt
                ? `Finished ${readableDate(book.finishedAt)}`
                : `Added ${readableDate(book.addedAt)}`}
            </p>
          ) : (
            <div className="feature-progress">
              <div className="track">
                <span style={{ width: progress + "%" }} />
              </div>
              <p>
                <span>
                  Page {book.currentPage} of {book.totalPages}
                </span>
                <span>{progress}%</span>
              </p>
            </div>
          )}
          <div className="actions">
            {!book.finishedAt &&
              (queued ? (
                <button className="btn primary" onClick={() => onStart(book)}>
                  <BookOpen />
                  Start reading
                </button>
              ) : (
                <button className="btn primary" onClick={() => onLog(book.id)}>
                  <PenLine />
                  Log pages
                </button>
              ))}
            {onOpen && (
              <button className="btn quiet" onClick={() => onOpen(book.id)}>
                Book details <ChevronRight />
              </button>
            )}
            {onOpenPdf && book.pdfPath && (
              <button className="btn" title={book.pdfPath} onClick={() => onOpenPdf(book)}>
                <FileText />
                Open PDF
              </button>
            )}
            {onEdit && (
              <button className="btn quiet" onClick={() => onEdit(book)}>
                Edit book
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function BookDetail({
  sessions,
  origin,
  onBack,
  ...props
}: Required<Omit<SpotlightProps, "onOpen">> & {
  sessions: ReadingSession[];
  origin: "home" | "library";
  onBack: () => void;
}) {
  const { book } = props;
  const queued = book.shelf === "readingList";
  return (
    <>
      <div className="wrap return">
        <button className="text-link" onClick={onBack}>
          <ArrowLeft />
          Back to {origin}
        </button>
      </div>
      <Spotlight {...props} />
      <div className="wrap">
        <div className="book-facts">
          {!queued && <span>Added {readableDate(book.addedAt)}</span>}
          {!queued && <span>{targetLabel(book)}</span>}
          {queued && <span>{book.pdfPath ? "PDF attached" : "No PDF attached"}</span>}
        </div>
        {queued ? (
          <p className="queue-note">Choose a reading goal when you start this book.</p>
        ) : (
          <BookInsights book={book} sessions={sessions} />
        )}
      </div>
    </>
  );
}
