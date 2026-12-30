import * as yauzl from "yauzl";

const MAX_ZIP_ENTRIES = 100;
const MAX_ENTRY_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_SIZE = 20 * 1024 * 1024;

export async function validateZipArchive(
  buffer: Buffer,
  requiredFile: "word/document.xml" | "xl/workbook.xml",
): Promise<void> {
  const zipFile = await yauzl.fromBufferPromise(buffer, {
    autoClose: true,
    lazyEntries: true,
    decodeStrings: true,
    validateEntrySizes: true,
    strictFileNames: true,
  });

  try {
    if (zipFile.entryCount > MAX_ZIP_ENTRIES) {
      throw new Error("Invalid ZIP archive");
    }

    let totalSize = 0;
    let hasRequiredFile = false;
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
        throw new Error("Invalid ZIP archive");
      }

      fileNames.add(fileName.toLowerCase());

      if (
        entry.isEncrypted() ||
        !entry.canDecodeFileData() ||
        !Number.isSafeInteger(entry.uncompressedSize) ||
        entry.uncompressedSize < 0 ||
        entry.uncompressedSize > MAX_ENTRY_SIZE
      ) {
        throw new Error("Invalid ZIP archive");
      }

      if (fileName.endsWith("/") && entry.uncompressedSize !== 0) {
        throw new Error("Invalid ZIP archive");
      }

      totalSize += entry.uncompressedSize;

      if (totalSize > MAX_TOTAL_UNCOMPRESSED_SIZE) {
        throw new Error("Invalid ZIP archive");
      }

      if (fileName === requiredFile) {
        hasRequiredFile = true;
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
            throw new Error("Invalid ZIP archive");
          }
        }

        if (actualSize !== entry.uncompressedSize) {
          throw new Error("Invalid ZIP archive");
        }
      }
    }

    if (!hasRequiredFile) {
      throw new Error("Invalid ZIP archive");
    }
  } finally {
    zipFile.close();
  }
}
