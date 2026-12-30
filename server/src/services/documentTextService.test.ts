import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { extractTextFromFile } from "./documentTextService.js";

describe("extractTextFromFile", () => {
  it("should extract text from a TXT file", async () => {
    const buffer = Buffer.from("Hello world", "utf-8");

    await expect(extractTextFromFile(buffer, "txt")).resolves.toEqual({
      text: "Hello world",
      sections: [{ text: "Hello world", start: 0 }],
    });
  });

  it("should extract Hebrew text from a TXT file", async () => {
    const content = "שלום עולם\nזהו מסמך בדיקה";
    const buffer = Buffer.from(content, "utf-8");

    await expect(extractTextFromFile(buffer, "txt")).resolves.toHaveProperty(
      "text",
      content,
    );
  });

  it("should extract Hebrew text from a Markdown file", async () => {
    const content = "# כותרת\nתוכן בעברית";
    const buffer = Buffer.from(content, "utf-8");

    await expect(extractTextFromFile(buffer, "md")).resolves.toHaveProperty(
      "text",
      content,
    );
  });

  it("should extract text from an English Markdown file", async () => {
    const content = "# Project Overview\nThis is a test document.";
    const buffer = Buffer.from(content, "utf-8");

    await expect(extractTextFromFile(buffer, "md")).resolves.toHaveProperty(
      "text",
      content,
    );
  });

  it("should normalize spaces and line endings in a text file", async () => {
    const buffer = Buffer.from("# Title\r\n\r\n\r\none   two", "utf-8");

    await expect(extractTextFromFile(buffer, "md")).resolves.toHaveProperty(
      "text",
      "# Title\n\none two",
    );
  });

  it("should split Markdown by headings and ignore code blocks", async () => {
    const content = [
      "Intro",
      "# מבוא #",
      "Text",
      "```bash",
      "# not a heading",
      "```",
      "#hashtag",
      "## C#",
      "End",
    ].join("\n");

    const { sections } = await extractTextFromFile(Buffer.from(content), "md");

    expect(sections.map(({ heading }) => heading)).toEqual([
      undefined,
      "מבוא",
      "C#",
    ]);
    expect(sections[1]?.text).toContain("# not a heading");
  });

  it("should find Markdown headings after inline code with three backticks", async () => {
    const { sections } = await extractTextFromFile(
      Buffer.from("# A\n```npm test```\n# B\nText"),
      "md",
    );

    expect(sections.map(({ heading }) => heading)).toEqual(["A", "B"]);
  });

  it("should split DOCX by heading styles", async () => {
    const relationships =
      "http://schemas.openxmlformats.org/package/2006/relationships";
    const officeRelationships =
      "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    const paragraph = (text: string, style = "") =>
      `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}<w:r><w:t>${text}</w:t></w:r></w:p>`;
    const zip = new JSZip();

    zip.file(
      "[Content_Types].xml",
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    );
    zip.file(
      "_rels/.rels",
      `<Relationships xmlns="${relationships}"><Relationship Id="r1" Type="${officeRelationships}/officeDocument" Target="word/document.xml"/></Relationships>`,
    );
    zip.file(
      "word/_rels/document.xml.rels",
      `<Relationships xmlns="${relationships}"><Relationship Id="r1" Type="${officeRelationships}/styles" Target="styles.xml"/></Relationships>`,
    );
    zip.file(
      "word/styles.xml",
      `<w:styles xmlns:w="${word}"><w:style w:type="paragraph" w:styleId="1"><w:name w:val="heading 1"/></w:style></w:styles>`,
    );
    zip.file(
      "word/document.xml",
      `<w:document xmlns:w="${word}"><w:body>${paragraph("סיכום")}${paragraph("מבוא", "1")}<w:tbl><w:tr><w:tc>${paragraph("תא בטבלה")}</w:tc></w:tr></w:tbl>${paragraph("סיכום", "1")}${paragraph("סוף")}</w:body></w:document>`,
    );

    const buffer = await zip.generateAsync({ type: "nodebuffer" });
    const { sections } = await extractTextFromFile(buffer, "docx");

    expect(sections.map(({ heading, text }) => [heading, text])).toEqual([
      [undefined, "סיכום"],
      ["מבוא", "מבוא\n\nתא בטבלה"],
      ["סיכום", "סיכום\n\nסוף"],
    ]);
  });

  it("should reject an empty file", async () => {
    const buffer = Buffer.from("   ", "utf-8");

    await expect(extractTextFromFile(buffer, "txt")).rejects.toThrow(
      "No extractable text found in file",
    );
  });

  it("should extract text from a DOCX file", async () => {
    const buffer = fs.readFileSync(
      path.resolve("server/src/services/fixtures/test-document.docx"),
    );

    await expect(extractTextFromFile(buffer, "docx")).resolves.toHaveProperty(
      "text",
      "DocuMind DOCX test content",
    );
  });

  it("should extract Hebrew text from a DOCX file", async () => {
    const content = "שלום עולם\n\nזהו מסמך DOCX בעברית";
    const zip = new JSZip();

    zip.file(
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8"?>
    <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    </Types>`,
    );

    zip.file(
      "word/document.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p>
          <w:r><w:t>שלום עולם</w:t></w:r>
        </w:p>
        <w:p>
          <w:r><w:t>זהו מסמך DOCX בעברית</w:t></w:r>
        </w:p>
      </w:body>
    </w:document>`,
    );

    const buffer = await zip.generateAsync({ type: "nodebuffer" });

    await expect(extractTextFromFile(buffer, "docx")).resolves.toHaveProperty(
      "text",
      content,
    );
  });

  it("should reject a text file with invalid UTF-8 encoding", async () => {
    const buffer = Buffer.from([0xff, 0xfe, 0xfd]);

    await expect(extractTextFromFile(buffer, "txt")).rejects.toThrow(
      "Invalid text file encoding",
    );
  });

  it("should reject a ZIP archive that is not a DOCX document", async () => {
    const buffer = Buffer.from(
      "PK\u0003\u0004This is not a valid DOCX archive",
    );

    await expect(extractTextFromFile(buffer, "docx")).rejects.toThrow(
      "Invalid DOCX file",
    );
  });

  it("should reject a valid ZIP archive that is not a DOCX document", async () => {
    const buffer = Buffer.from(
      "UEsDBBQAAAAIAHGnZV3Tb6+qKwAAACwAAAAKAAAAcmVhZG1lLnR4dAvJyCxWAKJEhbLEnMwUhSjPAIWk0hKFvPwSoJiLv3OEQkp+cmlual6JHgBQSwECFAAUAAAACABxp2Vd02+vqisAAAAsAAAACgAAAAAAAAAAAAAAAAAAAAAAcmVhZG1lLnR4dFBLBQYAAAAAAQABADgAAABTAAAAAAA=",
      "base64",
    );

    await expect(extractTextFromFile(buffer, "docx")).rejects.toThrow(
      "Invalid DOCX file",
    );
  });

  it("should reject an invalid DOCX file", async () => {
    const buffer = Buffer.from("This is not a valid DOCX file", "utf-8");

    await expect(extractTextFromFile(buffer, "docx")).rejects.toThrow(
      "Invalid DOCX file",
    );
  });

  it("should reject a DOCX archive with more than 100 entries", async () => {
    const zip = new JSZip();

    for (let i = 0; i < 101; i++) {
      zip.file(`entry-${i}.txt`, "test");
    }

    zip.file("word/document.xml", "<document/>");

    const buffer = await zip.generateAsync({ type: "nodebuffer" });

    await expect(extractTextFromFile(buffer, "docx")).rejects.toThrow(
      "Invalid DOCX file",
    );
  });

  it("should reject a DOCX archive with an entry larger than 10 MB", async () => {
    const zip = new JSZip();

    zip.file("word/document.xml", "A".repeat(10 * 1024 * 1024 + 1));

    const buffer = await zip.generateAsync({ type: "nodebuffer" });

    await expect(extractTextFromFile(buffer, "docx")).rejects.toThrow(
      "Invalid DOCX file",
    );
  });

  it("should reject a DOCX archive with total uncompressed size larger than 20 MB", async () => {
    const zip = new JSZip();

    zip.file("word/document.xml", "A".repeat(8 * 1024 * 1024));
    zip.file("word/header1.xml", "B".repeat(8 * 1024 * 1024));
    zip.file("word/footer1.xml", "C".repeat(8 * 1024 * 1024));

    const buffer = await zip.generateAsync({ type: "nodebuffer" });

    await expect(extractTextFromFile(buffer, "docx")).rejects.toThrow(
      "Invalid DOCX file",
    );
  });

  it("should reject a DOCX archive with document.xml larger than 10 MB", async () => {
    const zip = new JSZip();

    zip.file("word/document.xml", "A".repeat(10 * 1024 * 1024 + 1));

    const buffer = await zip.generateAsync({ type: "nodebuffer" });

    await expect(extractTextFromFile(buffer, "docx")).rejects.toThrow(
      "Invalid DOCX file",
    );
  });

  it("should reject a DOCX archive with an invalid file path", async () => {
    const zip = new JSZip();

    zip.file("../word/document.xml", "<document/>");

    const buffer = await zip.generateAsync({ type: "nodebuffer" });

    await expect(extractTextFromFile(buffer, "docx")).rejects.toThrow(
      "Invalid DOCX file",
    );
  });
});
