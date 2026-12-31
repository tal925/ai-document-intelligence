import { useState } from "react";
import { formatDate, type Language, type Translate } from "../i18n.js";
import type { DocumentSummary } from "../services/documentApi.js";
import { StatusMessage } from "./StatusMessage.js";

const INITIAL_VISIBLE_DOCUMENTS = 3;

const STATUS_LABEL_KEYS = {
  pending: "statusPending",
  processing: "statusProcessing",
  failed: "statusFailed",
} as const;

interface DocumentLibraryProps {
  t: Translate;
  language: Language;
  documents: DocumentSummary[];
  loading: boolean;
  error: string;
  successMessage: string;
  selectedDocumentId: string;
  deletingDocumentId: string;
  disabled: boolean;
  onSelect: (document: DocumentSummary) => void;
  onDelete: (document: DocumentSummary) => void;
  onRetry: () => void;
}

export function DocumentLibrary({
  t,
  language,
  documents,
  loading,
  error,
  successMessage,
  selectedDocumentId,
  deletingDocumentId,
  disabled,
  onSelect,
  onDelete,
  onRetry,
}: DocumentLibraryProps) {
  const [showAll, setShowAll] = useState(false);

  const visibleDocuments = showAll
    ? documents
    : documents.slice(0, INITIAL_VISIBLE_DOCUMENTS);

  return (
    <>
      {loading ? (
        <p className="hint">{t("loadingDocuments")}</p>
      ) : documents.length > 0 ? (
        <>
          <div className="document-list">
            {visibleDocuments.map((document) => (
              <div className="document-item-wrapper" key={document.id}>
                <button
                  className={`document-item ${
                    selectedDocumentId === document.id ? "selected" : ""
                  }`}
                  type="button"
                  disabled={document.status !== "completed" || disabled}
                  aria-pressed={selectedDocumentId === document.id}
                  onClick={() => onSelect(document)}
                >
                  <span className="document-name" dir="auto">
                    {document.fileName}
                  </span>

                  {document.status !== "completed" && (
                    <span className={`document-status ${document.status}`}>
                      {t(STATUS_LABEL_KEYS[document.status])}
                    </span>
                  )}

                  <span className="document-date">
                    {formatDate(document.updatedAt, language)}
                  </span>
                </button>

                <button
                  className="delete-document-button"
                  type="button"
                  aria-label={`${t("delete")} ${document.fileName}`}
                  title={t("delete")}
                  disabled={disabled}
                  onClick={() => onDelete(document)}
                >
                  {deletingDocumentId === document.id ? (
                    <span className="delete-loading">...</span>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M3 6h18" />
                      <path d="M8 6V4h8v2" />
                      <path d="m19 6-1 14H6L5 6" />
                      <path d="M10 11v5M14 11v5" />
                    </svg>
                  )}
                </button>
              </div>
            ))}
          </div>

          {documents.length > INITIAL_VISIBLE_DOCUMENTS && (
            <button
              className="library-toggle-button"
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll((current) => !current)}
            >
              {showAll
                ? language === "he"
                  ? "הצג פחות"
                  : "Show less"
                : language === "he"
                  ? `הצג את כל ${documents.length} המסמכים`
                  : `Show all ${documents.length} documents`}

              <span aria-hidden="true">{showAll ? "↑" : "↓"}</span>
            </button>
          )}
        </>
      ) : (
        !error && <p className="hint">{t("noDocuments")}</p>
      )}

      {successMessage && (
        <StatusMessage type="success">{successMessage}</StatusMessage>
      )}

      {error && (
        <StatusMessage type="error">
          {error}{" "}
          <button type="button" onClick={onRetry}>
            {t("retry")}
          </button>
        </StatusMessage>
      )}
    </>
  );
}
