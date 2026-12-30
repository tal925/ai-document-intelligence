import { normalizeText } from "./textNormalizationService.js";

export interface TextLocation {
  page?: number;
  lastPage?: number;
  heading?: string;
}

export interface SectionInput {
  text: string;
  page?: number;
  heading?: string;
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

  return {
    ...(page !== undefined && { page }),
    ...(lastPage !== undefined && lastPage !== page && { lastPage }),
    ...(heading !== undefined && { heading }),
  };
}
