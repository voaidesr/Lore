import {
  getDocument,
  GlobalWorkerOptions,
  PasswordException,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

const assets = import.meta.glob<string>(
  [
    "/node_modules/pdfjs-dist/{cmaps,standard_fonts}/*.{bcmap,pfb,ttf}",
    "/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg}.wasm",
  ],
  { eager: true, import: "default", query: "?url&no-inline" },
);

// Fetch the bundled resources by their Vite-generated URLs, including on Tauri's custom protocol.
class PdfAssets {
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const folders: Record<string, string> = {
      cMapUrl: "cmaps",
      standardFontDataUrl: "standard_fonts",
      wasmUrl: "wasm",
    };
    const url = assets[`/node_modules/pdfjs-dist/${folders[kind]}/${filename}`];
    if (!url) throw new Error(`Missing PDF resource: ${filename}`);

    const response = await fetch(url);
    if (!response.ok) throw new Error(`Unable to load PDF resource: ${filename}`);
    return new Uint8Array(await response.arrayBuffer());
  }
}

function metadataText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function readPdf(
  data: Uint8Array,
  filename: string,
): Promise<{
  title: string;
  author: string;
  totalPages: string;
  coverImage: string;
}> {
  let title =
    filename
      .split(/[\\/]/)
      .pop()
      ?.replace(/\.pdf$/i, "")
      .trim() || "Untitled";
  let author = "";
  let coverImage = "";
  const task = getDocument({
    data,
    BinaryDataFactory: PdfAssets,
    useWorkerFetch: false,
    disableWorkerRendering: true,
  });

  try {
    const pdf = await task.promise;
    const totalPages = String(pdf.numPages);
    try {
      const { info, metadata } = await pdf.getMetadata();
      const { Title, Author } = info as { Title?: unknown; Author?: unknown };
      title = metadataText(Title) || metadataText(metadata?.get("dc:title")) || title;
      const creators = metadata?.get("dc:creator");
      author =
        metadataText(Author) ||
        (Array.isArray(creators)
          ? creators.map(metadataText).filter(Boolean).join(", ")
          : metadataText(creators));
    } catch {
      // The filename and page count are still available.
    }

    const canvas = document.createElement("canvas");
    try {
      const page = await pdf.getPage(1);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(1, 400 / size.width, 600 / size.height),
      });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport, background: "white" }).promise;
      coverImage = canvas.toDataURL("image/jpeg", 0.85);
    } catch {
      // Metadata remains useful even when a cover cannot be rendered.
    } finally {
      canvas.width = canvas.height = 0;
    }

    return { title, author, totalPages, coverImage };
  } catch (error) {
    throw new Error(
      error instanceof PasswordException
        ? "This PDF is password-protected."
        : "This PDF could not be read.",
    );
  } finally {
    await task.destroy().catch(() => undefined);
  }
}
