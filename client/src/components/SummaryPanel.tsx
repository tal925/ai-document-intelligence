import { useState } from "react";
import { getFriendlyErrorMessage } from "../errorMessages.js";
import type { Language, Translate } from "../i18n.js";
import { summarizeDocument } from "../services/documentApi.js";
import { StatusMessage } from "./StatusMessage.js";

interface SummaryPanelProps {
  t: Translate;
  language: Language;
  // Empty when no document is selected. Render the panel with a key that
  // includes this ID, so its state is cleared when the document changes.
  documentId: string;
}

export function SummaryPanel({ t, language, documentId }: SummaryPanelProps) {
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function handleSummarize() {
    if (!documentId || loading) return;

    setLoading(true);
    setSummary("");
    setError(null);

    try {
      const result = await summarizeDocument(documentId);
      setSummary(result.summary);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="summary-title">
      <div className="panel-heading">
        <span className="step-number">03</span>
        <div>
          <h2 id="summary-title">{t("summaryTitle")}</h2>
          <p>{t("summaryDescription")}</p>
        </div>
      </div>

      <button
        className="ask-button"
        type="button"
        disabled={!documentId || loading}
        onClick={() => void handleSummarize()}
      >
        {loading ? t("summarizing") : t("summarize")}
        {!loading && <span aria-hidden="true">✦</span>}
      </button>

      {error !== null && (
        <StatusMessage type="error">
          {getFriendlyErrorMessage(error, language, "summaryFailed")}
        </StatusMessage>
      )}

      {summary ? (
        <p className="answer-text panel-result" dir="auto">
          {summary}
        </p>
      ) : (
        <p className="hint" role={loading ? "status" : undefined}>
          {loading
            ? t("summaryLoading")
            : documentId
              ? t("summaryHint")
              : t("toolsSelectDocument")}
        </p>
      )}
    </section>
  );
}
