import {
  findLocation,
  type ExtractedDocument,
  type TextLocation,
} from "./documentSections.js";

export interface TextChunk extends TextLocation {
  index: number;
  content: string;
}

interface TextPart {
  start: number;
  content: string;
}

const DEFAULT_OVERLAP = 150;

// Rebuild the document text from its chunks, without the repeated overlap.
export function joinChunks(
  chunks: TextChunk[],
  maxOverlap: number = DEFAULT_OVERLAP,
): string {
  let text = "";

  for (const { content } of chunks) {
    let overlap = Math.min(maxOverlap, text.length, content.length);

    // Find the longest repeated part. A shorter match counts only when it
    // starts at a word, so a single matching letter is not removed.
    while (
      overlap > 0 &&
      !(
        text.endsWith(content.slice(0, overlap)) &&
        (overlap === maxOverlap ||
          overlap === text.length ||
          /\s/.test(text[text.length - overlap - 1]!))
      )
    ) {
      overlap--;
    }

    text += overlap > 0 ? content.slice(overlap) : `\n${content}`;
  }

  return text.trim();
}

// Split document text into smaller chunks with overlapping content.
export function chunkText(
  text: string,
  chunkSize: number = 1000,
  overlap: number = DEFAULT_OVERLAP,
): TextChunk[] {
  return splitText(text, chunkSize, overlap).map(({ content }, index) => ({
    index,
    content,
  }));
}

export function chunkDocument(
  document: ExtractedDocument,
  chunkSize: number = 1000,
  overlap: number = DEFAULT_OVERLAP,
): TextChunk[] {
  return splitText(document.text, chunkSize, overlap).map(
    ({ start, content }, index) => ({
      index,
      content,
      ...findLocation(document.sections, start, start + content.length),
    }),
  );
}

function splitText(
  text: string,
  chunkSize: number,
  overlap: number,
): TextPart[] {
  // Validate chunk configuration.
  if (chunkSize <= 0 || overlap < 0 || overlap >= chunkSize) {
    throw new Error("Invalid chunk size or overlap");
  }

  const normalizedText = text.trim();

  // Return an empty array when the document has no text.
  if (!normalizedText) {
    return [];
  }

  const textStart = text.length - text.trimStart().length;
  const parts: TextPart[] = [];
  let start = 0;

  while (start < normalizedText.length) {
    let end = Math.min(start + chunkSize, normalizedText.length);

    // Prefer ending at a word boundary when possible.
    if (end < normalizedText.length) {
      const lastSpace = normalizedText.lastIndexOf(" ", end);

      if (lastSpace > start) {
        end = lastSpace;
      }
    }

    const slice = normalizedText.slice(start, end);
    const content = slice.trim();

    if (content) {
      parts.push({
        start: textStart + start + slice.length - slice.trimStart().length,
        content,
      });
    }

    if (end === normalizedText.length) {
      break;
    }

    // Keep part of the previous chunk to preserve context.
    start = Math.max(start + 1, end - overlap);

    // Avoid starting in the middle of a word.
    // Move to a word boundary only if a space exists.
    const nextSpace = normalizedText.indexOf(" ", start);

    if (nextSpace !== -1 && nextSpace < end) {
      start = nextSpace + 1;
    }

    // Skip whitespace before the next chunk.
    while (start < normalizedText.length && normalizedText[start] === " ") {
      start++;
    }
  }

  return parts;
}
