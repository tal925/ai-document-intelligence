import { Worker } from "node:worker_threads";
import { validateZipArchive } from "./zipValidationService.js";

export type CellValue = string | number | boolean | Date | null;

export interface TableRow {
  row: number;
  cells: CellValue[];
}

export interface XlsxSheet {
  sheet: string;
  rows: TableRow[];
}

const MAX_WORKER_MEMORY_MB = 256;
const WORKER_TIMEOUT_MS = 10_000;

let previousRead: Promise<unknown> = Promise.resolve();

export async function readXlsxSheets(buffer: Buffer): Promise<XlsxSheet[]> {
  await validateZipArchive(buffer, "xl/workbook.xml");

  const result = previousRead.then(() => runWorker(buffer));
  previousRead = result.catch(() => undefined);

  return result;
}

function runWorker(buffer: Buffer): Promise<XlsxSheet[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./xlsxWorker.mjs", import.meta.url), {
      workerData: buffer,
      resourceLimits: { maxOldGenerationSizeMb: MAX_WORKER_MEMORY_MB },
    });
    const timer = setTimeout(() => void worker.terminate(), WORKER_TIMEOUT_MS);

    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("Invalid XLSX file"));
    });
  });
}
