import { parentPort, workerData } from "node:worker_threads";
import readXlsxFile from "read-excel-file/node";

const sheets = await readXlsxFile(Buffer.from(workerData));

parentPort.postMessage(
  sheets.map(({ sheet, data }) => ({
    sheet,
    rows: data
      .map((cells, index) => ({ row: index + 1, cells }))
      .filter(({ cells }) => cells.some((cell) => cell !== null)),
  })),
);
