import type { Translate } from "../i18n.js";
import { StatusMessage } from "./StatusMessage.js";

const ACCEPTED_FILE_TYPES = [
  ".pdf",
  ".txt",
  ".md",
  ".docx",
  ".csv",
  ".xlsx",
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
].join(",");

interface DocumentUploadProps {
  t: Translate;
  selectedFile: File | null;
  uploading: boolean;
  disabled: boolean;
  message: string;
  error: string;
  successMessage: string;
  onFileChange: (file: File | undefined) => void;
}

export function DocumentUpload({
  t,
  selectedFile,
  uploading,
  disabled,
  message,
  error,
  successMessage,
  onFileChange,
}: DocumentUploadProps) {
  return (
    <div className="upload-section">
      <div className="upload-section-heading">
        <span className="upload-small-icon" aria-hidden="true">
          ↑
        </span>
        <strong>{t("uploadTitle")}</strong>
      </div>

      <label className="upload-area">
        {selectedFile && <strong dir="auto">{selectedFile.name}</strong>}

        <span className="upload-button">{t("chooseDocument")}</span>

        <span>{t("supportedFiles")}</span>

        <input
          type="file"
          accept={ACCEPTED_FILE_TYPES}
          disabled={disabled}
          onChange={(event) => {
            onFileChange(event.target.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </label>

      {error ? (
        <StatusMessage type="error">{error}</StatusMessage>
      ) : uploading ? (
        <p className="hint upload-hint" role="status">
          {t("uploading")}
        </p>
      ) : successMessage ? (
        <StatusMessage type="success">{successMessage}</StatusMessage>
      ) : (
        <p className="hint upload-hint">{message || t("uploadHint")}</p>
      )}
    </div>
  );
}
