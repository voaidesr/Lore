export type BookResult = {
  title: string;
  author: string;
  totalPages: string;
  coverImage: string;
};

type OpenLibraryBook = {
  title?: string;
  author_name?: string[];
  number_of_pages_median?: number;
  cover_i?: number;
};

export async function searchBooks(query: string, signal: AbortSignal): Promise<BookResult[]> {
  const params = new URLSearchParams({
    q: query,
    fields: "title,author_name,number_of_pages_median,cover_i",
    limit: "5",
  });

  const response = await fetch(`https://openlibrary.org/search.json?${params}`, { signal });
  if (!response.ok) {
    throw new Error(`Open Library search failed (${response.status}).`);
  }

  const { docs } = (await response.json()) as { docs: OpenLibraryBook[] };
  return docs.map((book) => ({
    title: book.title ?? "",
    author: book.author_name?.join(", ") ?? "",
    totalPages:
      book.number_of_pages_median && book.number_of_pages_median > 0
        ? String(book.number_of_pages_median)
        : "",
    coverImage:
      book.cover_i && book.cover_i > 0
        ? `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg`
        : "",
  }));
}
