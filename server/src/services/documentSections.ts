import { normalizeText } from "./textNormalizationService.js";

export const MAX_DOCUMENT_TEXT_LENGTH = 100_000;

export interface TextLocation {
  page?: number;
  lastPage?: number;
  heading?: string;
  sheet?: string;
  row?: number;
  lastRow?: number;
}

export interface SectionInput {
  text: string;
  page?: number;
  heading?: string;
  sheet?: string;
  row?: number;
}

export interface DocumentSection extends SectionInput {
  start: number;
}

export interface ExtractedDocument {
  text: string;
  sections: DocumentSection[];
}

export function buildDocument(inputs: SectionInput[]): ExtractedDocument {
  const sections: DocumentSection[] = [];
  let text = "";

  for (const input of inputs) {
    const sectionText = normalizeText(input.text);
    if (!sectionText) continue;
    if (text) text += "\n\n";
    sections.push({ ...input, text: sectionText, start: text.length });
    text += sectionText;
  }

  return { text, sections };
}

function findMainSheet(
  overlaps: { section: DocumentSection; length: number }[],
): string | undefined {
  const lengths = new Map<string | undefined, number>();

  for (const { section, length } of overlaps) {
    lengths.set(section.sheet, (lengths.get(section.sheet) ?? 0) + length);
  }

  return [...lengths].reduce((best, current) =>
    current[1] > best[1] ? current : best,
  )[0];
}

export function findLocation(
  sections: DocumentSection[],
  start: number,
  end: number,
): TextLocation {
  const overlaps = sections
    .map((section) => ({
      section,
      length:
        Math.min(end, section.start + section.text.length) -
        Math.max(start, section.start),
    }))
    .filter(({ length }) => length > 0);

  if (overlaps.length === 0) return {};

  const page = overlaps[0]!.section.page;
  const lastPage = overlaps.at(-1)!.section.page;
  const { heading } = overlaps.reduce((best, current) =>
    current.length > best.length ? current : best,
  ).section;
  const sheet = findMainSheet(overlaps);
  const sheetOverlaps = overlaps.filter(
    ({ section }) => section.sheet === sheet,
  );
  const row = sheetOverlaps[0]!.section.row;
  const lastRow = sheetOverlaps.at(-1)!.section.row;

  return {
    ...(page !== undefined && { page }),
    ...(lastPage !== undefined && lastPage !== page && { lastPage }),
    ...(heading !== undefined && { heading }),
    ...(sheet !== undefined && { sheet }),
    ...(row !== undefined && { row }),
    ...(lastRow !== undefined && lastRow !== row && { lastRow }),
  };
}
