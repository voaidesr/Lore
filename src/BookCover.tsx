import { convertFileSrc, isTauri } from "@tauri-apps/api/core";
import { useState } from "react";
import type { Book } from "./types";
import "./BookCover.css";

export function BookCover({
  book,
  standalone = false,
}: {
  book: Pick<Book, "title" | "author" | "coverImage">;
  standalone?: boolean;
}) {
  const src = resolveCoverSource(book.coverImage);
  const [failed, setFailed] = useState<string>();
  // Keep the jacket consistent across shelves and reading sessions.
  const hash = Array.from(book.title + book.author).reduce(
    (value, char) => Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0,
    2166136261,
  );
  const edition = (hash >>> 12) % 6;
  const design = hash % 3;
  const longestWord = Math.max(...book.title.split(/\s+/).map((word) => word.length));
  const size = Math.max(8, Math.min(book.title.length > 24 ? 12 : 16, 136 / longestWord));
  return (
    <span className="book-cover" aria-hidden={!standalone}>
      {src && failed !== src ? (
        <img
          src={src}
          alt={standalone ? book.title : ""}
          decoding="async"
          onError={() => setFailed(src)}
        />
      ) : (
        <span className={`jacket edition-${edition} design-${design}`}>
          <span style={{ fontSize: size + "cqw" }}>{book.title}</span>
          <span>{book.author}</span>
        </span>
      )}
    </span>
  );
}

function resolveCoverSource(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (/^(https?:|data:|asset:)/i.test(trimmed)) {
    return trimmed;
  }

  if (isTauri() && trimmed.startsWith("file://")) {
    return convertFileSrc(trimmed.replace("file://", ""));
  }

  if (isTauri() && trimmed.startsWith("/")) {
    return convertFileSrc(trimmed);
  }

  return trimmed;
}
