import mammoth from "mammoth";
import {
  buildDocument,
  type ExtractedDocument,
  type SectionInput,
} from "./documentSections.js";
import { readCsvRows, tableToSections } from "./tableService.js";
import { readXlsxSheets } from "./xlsxService.js";
import { validateZipArchive } from "./zipValidationService.js";

export type SupportedTextFileType = "txt" | "md" | "docx" | "csv" | "xlsx";

interface DocxElement {
  type: string;
  value?: string;
  styleName?: string | null;
  children?: DocxElement[];
}

function getDocxText(element: DocxElement): string {
  if (element.type === "text") return element.value ?? "";
  if (element.type === "tab") return "\t";

  return (element.children ?? []).map(getDocxText).join("");
}

function getDocxParagraphs(element: DocxElement): DocxElement[] {
  return element.type === "paragraph"
    ? [element]
    : (element.children ?? []).flatMap(getDocxParagraphs);
}

async function readDocxSections(buffer: Buffer): Promise<SectionInput[]> {
  let root: DocxElement = { type: "document" };

  await mammoth.convertToHtml(
    { buffer },
    {
      convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
      transformDocument: (document: DocxElement) => {
        root = document;
        return document;
      },
    },
  );

  const sections: SectionInput[] = [{ text: "" }];

  for (const paragraph of getDocxParagraphs(root)) {
    const text = getDocxText(paragraph);
    const heading = text.trim().replace(/\s+/g, " ");

    if (heading && /^heading [1-6]$/i.test(paragraph.styleName ?? "")) {
      sections.push({ text: "", heading });
    }

    sections.at(-1)!.text += `${text}\n\n`;
  }

  return sections;
}

function splitMarkdownSections(text: string): SectionInput[] {
  const sections: SectionInput[] = [{ text: "" }];
  let fence = "";

  for (const line of text.split(/\r\n?|\n/)) {
    const marker = /^ {0,3}(`{3,}(?!.*`)|~{3,})(.*)$/.exec(line);

    if (marker) {
      const [, characters, rest] = marker;

      if (!fence) {
        fence = characters!;
      } else if (characters!.startsWith(fence) && !rest!.trim()) {
        fence = "";
      }
    }

    const heading = fence
      ? undefined
      : /^ {0,3}#{1,6}[ \t]+(.*)$/
          .exec(line)?.[1]!
          .trim()
          .replace(/(^|[ \t])#+$/, "")
          .trim();

    if (heading) {
      sections.push({ text: "", heading });
    }

    sections.at(-1)!.text += `${line}\n`;
  }

  return sections;
}

export async function extractTextFromFile(
  buffer: Buffer,
  fileType: SupportedTextFileType,
): Promise<ExtractedDocument> {
  let sections: SectionInput[];

  if (fileType === "docx") {
    try {
      await validateZipArchive(buffer, "word/document.xml");

      sections = await readDocxSections(buffer);
    } catch {
      throw new Error("Invalid DOCX file");
    }
  } else if (fileType === "xlsx") {
    try {
      const sheets = await readXlsxSheets(buffer);
      sections = sheets.flatMap(({ sheet, rows }) =>
        tableToSections(rows, sheet),
      );
    } catch {
      throw new Error("Invalid XLSX file");
    }
  } else if (fileType === "csv") {
    try {
      sections = tableToSections(readCsvRows(buffer));
    } catch {
      throw new Error("Invalid CSV file");
    }
  } else {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      sections = fileType === "md" ? splitMarkdownSections(text) : [{ text }];
    } catch {
      throw new Error("Invalid text file encoding");
    }
  }

  const document = buildDocument(sections);

  if (!document.text) {
    throw new Error("No extractable text found in file");
  }

  return document;
}
