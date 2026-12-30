import { crc32, deflateRawSync } from "node:zlib";
import JSZip from "jszip";

const OFFICE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const SPREADSHEET = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

function createSheet(rows: string): string {
  return `<worksheet xmlns="${SPREADSHEET}"><sheetData>${rows}</sheetData></worksheet>`;
}

export function textCell(reference: string, text: string): string {
  return `<c r="${reference}" t="inlineStr"><is><t>${text}</t></is></c>`;
}

export function dateCell(reference: string, serial: number): string {
  return `<c r="${reference}" s="1"><v>${serial}</v></c>`;
}

export function addUnlistedSheet(archive: Buffer, rows: string): Buffer {
  const name = Buffer.from("xl/worksheets/sheet1.xml");
  const content = Buffer.from(createSheet(rows));
  const data = deflateRawSync(content);
  const header = Buffer.alloc(30);
  const endRecord = archive.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  const directoryOffset = archive.readUInt32LE(endRecord + 16);

  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(8, 8);
  header.writeUInt32LE(crc32(content), 14);
  header.writeUInt32LE(data.length, 18);
  header.writeUInt32LE(content.length, 22);
  header.writeUInt16LE(name.length, 26);

  const entry = Buffer.concat([header, name, data]);
  const result = Buffer.concat([
    archive.subarray(0, directoryOffset),
    entry,
    archive.subarray(directoryOffset),
  ]);

  result.writeUInt32LE(
    directoryOffset + entry.length,
    endRecord + entry.length + 16,
  );

  return result;
}

export async function createXlsx(
  sheets: { name: string; rows: string }[],
): Promise<Buffer> {
  const zip = new JSZip();
  const sheetList = sheets
    .map(
      ({ name }, index) =>
        `<sheet name="${name}" sheetId="${index + 1}" r:id="r${index + 1}"/>`,
    )
    .join("");
  const relationships = sheets
    .map(
      (_, index) =>
        `<Relationship Id="r${index + 1}" Type="${OFFICE}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
    )
    .join("");

  zip.file(
    "[Content_Types].xml",
    `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="r1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  zip.file(
    "xl/workbook.xml",
    `<workbook xmlns="${SPREADSHEET}" xmlns:r="${OFFICE}"><sheets>${sheetList}</sheets></workbook>`,
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<Relationships xmlns="${PACKAGE}/relationships">${relationships}<Relationship Id="styles" Type="${OFFICE}/styles" Target="styles.xml"/></Relationships>`,
  );
  zip.file(
    "xl/styles.xml",
    `<styleSheet xmlns="${SPREADSHEET}"><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>`,
  );

  sheets.forEach(({ rows }, index) => {
    zip.file(
      `xl/worksheets/sheet${index + 1}.xml`,
      createSheet(rows),
    );
  });

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
