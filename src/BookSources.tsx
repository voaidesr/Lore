import { isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { readFile } from "@tauri-apps/plugin-fs";
import { FileText, Search } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { BookCover } from "./BookCover";
import { searchBooks, type BookResult } from "./lib/bookSearch";

export function pickPdf() {
  return open({ multiple: false, filters: [{ name: "PDF", extensions: ["pdf"] }] });
}

export function BookPanel({
  children,
  onImport,
}: {
  children: ReactNode;
  onImport?: (book: BookResult & { pdfPath: string }) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [searching, setSearching] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");

  async function importPdf(file?: File) {
    setError("");
    try {
      const pdfPath = file ? "" : await pickPdf();
      if (pdfPath === null) return;
      setReading(true);
      const data = file ? new Uint8Array(await file.arrayBuffer()) : await readFile(pdfPath);
      const { readPdf } = await import("./lib/pdf");
      const book = await readPdf(data, file?.name ?? pdfPath);
      if (fileInput.current) onImport?.({ ...book, pdfPath });
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not read this PDF. Try another file.",
      );
    } finally {
      setReading(false);
    }
  }

  return (
    <section className="panel-content">
      <h2 id="panel-heading">{onImport ? "Add a book" : "Edit book"}</h2>
      {onImport &&
        (searching ? (
          <BookSearch
            onBack={() => setSearching(false)}
            onSelect={(book) => {
              onImport({ ...book, pdfPath: "" });
              setSearching(false);
            }}
          />
        ) : (
          <>
            <div className="book-sources">
              <button
                className="btn"
                type="button"
                disabled={reading}
                onClick={() => (isTauri() ? importPdf() : fileInput.current?.click())}
              >
                <FileText /> {reading ? "Reading…" : "From PDF"}
              </button>
              <button
                className="btn"
                type="button"
                disabled={reading}
                onClick={() => {
                  setSearching(true);
                  setError("");
                }}
              >
                <Search /> Search online
              </button>
            </div>
            {error && (
              <p className="panel-error" role="alert">
                {error}
              </p>
            )}
          </>
        ))}
      {!searching && !reading && children}
      {onImport && (
        <input
          ref={fileInput}
          hidden
          type="file"
          accept=".pdf,application/pdf"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importPdf(file);
            event.target.value = "";
          }}
        />
      )}
    </section>
  );
}

function BookSearch({
  onSelect,
  onBack,
}: {
  onSelect: (book: BookResult) => void;
  onBack: () => void;
}) {
  const request = useRef<AbortController | null>(null);
  const [results, setResults] = useState<BookResult[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => () => request.current?.abort(), []);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("query")).trim();
    if (!query) return;
    request.current?.abort();
    request.current = new AbortController();
    const { signal } = request.current;
    setResults([]);
    setStatus("Searching…");
    try {
      const books = await searchBooks(query, signal);
      if (signal.aborted) return;
      setResults(books);
      setStatus(books.length ? "" : "No books found. Try another title or author.");
    } catch {
      if (!signal.aborted)
        setStatus("Could not reach Open Library. Try again or enter details manually.");
    }
  }

  return (
    <form className="panel-form" onSubmit={search}>
      <label className="panel-field">
        <span>Search Open Library</span>
        <input name="query" type="search" autoFocus required placeholder="Title, author or ISBN" />
      </label>
      <div className="panel-actions">
        <button className="btn primary" type="submit">
          Search
        </button>
        <button className="btn quiet" type="button" onClick={onBack}>
          Back to form
        </button>
      </div>
      {status && (
        <p className="panel-subtitle" role="status">
          {status}
        </p>
      )}
      <div className="book-results">
        {results.map((book, index) => (
          <button key={index} type="button" className="book-result" onClick={() => onSelect(book)}>
            <BookCover book={book} />
            <span>
              {book.title}
              <small>
                {[book.author, book.totalPages && `${book.totalPages} pages`]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
          </button>
        ))}
      </div>
    </form>
  );
}
