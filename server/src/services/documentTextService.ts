import mammoth from "mammoth";
import * as yauzl from "yauzl";
import {
  buildDocument,
  type ExtractedDocument,
  type SectionInput,
} from "./documentSections.js";

export type SupportedTextFileType = "txt" | "md" | "docx";

interface DocxElement {
  type: string;
  value?: string;
  styleName?: string | null;
  children?: DocxElement[];
}

const MAX_ZIP_ENTRIES = 100;
const MAX_ENTRY_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_SIZE = 20 * 1024 * 1024;
const MAX_DOCUMENT_XML_SIZE = 10 * 1024 * 1024;

async function validateDocxArchive(buffer: Buffer): Promise<void> {
  const zipFile = await yauzl.fromBufferPromise(buffer, {
    autoClose: true,
    lazyEntries: true,
    decodeStrings: true,
    validateEntrySizes: true,
    strictFileNames: true,
  });

  try {
    if (zipFile.entryCount > MAX_ZIP_ENTRIES) {
      throw new Error("Invalid DOCX file");
    }

    let totalSize = 0;
    let hasDocumentXml = false;
    const fileNames = new Set<string>();

    for await (const entry of zipFile.eachEntry()) {
      const fileName = entry.fileName;

      if (
        !fileName ||
        yauzl.validateFileName(fileName) !== null ||
        fileName.startsWith("/") ||
        fileName.includes("\\") ||
        fileName.split("/").includes("..") ||
        fileNames.has(fileName.toLowerCase())
      ) {
        throw new Error("Invalid DOCX file");
      }

      fileNames.add(fileName.toLowerCase());

      if (
        entry.isEncrypted() ||
        !entry.canDecodeFileData() ||
        !Number.isSafeInteger(entry.uncompressedSize) ||
        entry.uncompressedSize < 0 ||
        entry.uncompressedSize > MAX_ENTRY_SIZE
      ) {
        throw new Error("Invalid DOCX file");
      }

      if (fileName.endsWith("/") && entry.uncompressedSize !== 0) {
        throw new Error("Invalid DOCX file");
      }

      totalSize += entry.uncompressedSize;

      if (totalSize > MAX_TOTAL_UNCOMPRESSED_SIZE) {
        throw new Error("Invalid DOCX file");
      }

      if (fileName === "word/document.xml") {
        hasDocumentXml = true;

        if (entry.uncompressedSize > MAX_DOCUMENT_XML_SIZE) {
          throw new Error("Invalid DOCX file");
        }
      }

      if (!fileName.endsWith("/")) {
        const stream = await zipFile.openReadStreamPromise(entry);
        let actualSize = 0;

        for await (const chunk of stream) {
          actualSize += chunk.length;

          if (
            actualSize > MAX_ENTRY_SIZE ||
            actualSize > entry.uncompressedSize
          ) {
            stream.destroy();
            throw new Error("Invalid DOCX file");
          }
        }

        if (actualSize !== entry.uncompressedSize) {
          throw new Error("Invalid DOCX file");
        }
      }
    }

    if (!hasDocumentXml) {
      throw new Error("Invalid DOCX file");
    }
  } finally {
    zipFile.close();
  }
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
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);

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

// Extract text from a supported document file.
export async function extractTextFromFile(
  buffer: Buffer,
  fileType: SupportedTextFileType,
): Promise<ExtractedDocument> {
  let sections: SectionInput[];

  if (fileType === "docx") {
    try {
      await validateDocxArchive(buffer);

      sections = await readDocxSections(buffer);
    } catch {
      throw new Error("Invalid DOCX file");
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
