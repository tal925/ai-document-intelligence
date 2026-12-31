import type { KeyboardEvent } from "react";
import { formatDate, type Language, type Translate } from "../i18n.js";
import type { DocumentSummary } from "../services/documentApi.js";

interface DuplicateDialogProps {
  t: Translate;
  language: Language;
  file: File;
  document: DocumentSummary;
  onReplace: () => void;
  onSaveAsNew: () => void;
  onCancel: () => void;
}

export function DuplicateDialog({
  t,
  language,
  file,
  document,
  onReplace,
  onSaveAsNew,
  onCancel,
}: DuplicateDialogProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      onCancel();
      return;
    }

    if (event.key !== "Tab") return;

    const buttons = event.currentTarget.querySelectorAll("button");
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const edge = event.shiftKey ? first : last;

    if (event.target === edge || event.target === event.currentTarget) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  return (
    <div
      className="duplicate-modal-overlay"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
    >
      <div
        className="duplicate-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="duplicate-title"
      >
        <h3 id="duplicate-title">{t("duplicateTitle")}</h3>

        <p>
          {t("duplicateDescription", {
            fileName: file.name,
            updatedAt: formatDate(document.updatedAt, language),
          })}
        </p>

        <div className="duplicate-modal-actions">
          <button type="button" onClick={onReplace}>
            {t("replaceDocument")}
          </button>

          <button type="button" onClick={onSaveAsNew}>
            {t("saveAsNew")}
          </button>

          <button type="button" autoFocus onClick={onCancel}>
            {t("cancelUpload")}
          </button>
        </div>
      </div>
    </div>
  );
}
