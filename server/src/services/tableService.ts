import { parse } from "csv-parse/sync";
import {
  MAX_DOCUMENT_TEXT_LENGTH,
  type SectionInput,
} from "./documentSections.js";
import type { CellValue, TableRow } from "./xlsxService.js";

const DELIMITERS = [",", ";", "\t"];

class TableTooLongError extends Error {}

function formatCell(cell: CellValue): string {
  if (cell === null) return "";

  if (cell instanceof Date) {
    return cell
      .toISOString()
      .replace("T00:00:00.000Z", "")
      .replace("T", " ")
      .replace(/\.\d+Z$/, "");
  }

  return String(cell).replace(/\s+/g, " ").trim();
}

function decodeCsv(buffer: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1255", { fatal: true }).decode(buffer);
  }
}

function findDelimiter(text: string): string {
  const firstLine = text
    .slice(0, 10_000)
    .trimStart()
    .replace(/(^|[,;\t\n])"(?:[^"]|"")*"/g, "$1")
    .split("\n")[0]!;
  const counts = DELIMITERS.map(
    (delimiter) => firstLine.split(delimiter).length,
  );

  return DELIMITERS[counts.indexOf(Math.max(...counts))]!;
}

export function readCsvRows(buffer: Buffer): TableRow[] {
  const decoded = decodeCsv(buffer);

  if (decoded.includes("\0")) {
    throw new Error("Invalid CSV file");
  }

  const delimiterLine = /^sep=([^"\r\n])\r?\n/i.exec(decoded);
  const text = decoded.slice(delimiterLine?.[0].length ?? 0);

  const rows: TableRow[] = [];
  let row = 0;
  let dataLength = 0;

  try {
    parse(text, {
      delimiter: delimiterLine?.[1] ?? findDelimiter(text),
      relax_column_count: true,
      relax_quotes: true,
      on_record: (record: string[]) => {
        row++;

        const cells = record.map(formatCell);
        const length = cells.join("").length;

        if (length === 0) return null;
        if (rows.length > 0) dataLength += length;

        rows.push({ row, cells });

        if (dataLength > MAX_DOCUMENT_TEXT_LENGTH) {
          throw new TableTooLongError();
        }

        return null;
      },
    });
  } catch (error) {
    if (!(error instanceof TableTooLongError)) throw error;
  }

  return rows;
}

export function tableToSections(
  rows: TableRow[],
  sheet?: string,
): SectionInput[] {
  const filled = rows
    .map(({ row, cells }) => ({ row, cells: cells.map(formatCell) }))
    .filter(({ cells }) => cells.some(Boolean));
  const [header, ...data] = filled;

  if (!header) return [];

  const lines = data.length > 0 ? data : [header];
  const sections: SectionInput[] = [];
  let length = 0;

  for (const { row, cells } of lines) {
    const text = cells
      .map((cell, index) => {
        const title = data.length > 0 ? header.cells[index] : "";

        return cell && title ? `${title}: ${cell}` : cell;
      })
      .filter(Boolean)
      .join(" | ");

    sections.push({ text, row, ...(sheet !== undefined && { sheet }) });
    length += text.length;

    if (length > MAX_DOCUMENT_TEXT_LENGTH) break;
  }

  return sections;
}
