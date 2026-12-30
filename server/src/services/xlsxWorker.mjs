import { parentPort, workerData } from "node:worker_threads";
import readXlsxFile from "read-excel-file/universal-single-thread";

const sheets = await readXlsxFile(new Uint8Array(workerData).buffer);

parentPort.postMessage(
  sheets.map(({ sheet, data }) => ({
    sheet,
    rows: data
      .map((cells, index) => ({ row: index + 1, cells }))
      .filter(({ cells }) => cells.some((cell) => cell !== null)),
  })),
);
