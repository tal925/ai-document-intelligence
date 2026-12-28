import { useState } from "react";
import { getFriendlyErrorMessage } from "../errorMessages.js";
import type { Language, Translate } from "../i18n.js";
import {
  searchDocument,
  type DocumentSource,
} from "../services/documentApi.js";
import { SourceList } from "./SourceList.js";
import { StatusMessage } from "./StatusMessage.js";

// The same limit as the server.
const MAX_QUERY_LENGTH = 2_000;

interface SearchPanelProps {
  t: Translate;
  language: Language;
  // Empty when no document is selected. Render the panel with a key that
  // includes this ID, so its state is cleared when the document changes.
  documentId: string;
}

export function SearchPanel({ t, language, documentId }: SearchPanelProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DocumentSource[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function handleSearch() {
    if (!documentId || !query.trim() || loading) return;

    setLoading(true);
    setResults(null);
    setError(null);

    try {
      const result = await searchDocument(documentId, query.trim());
      setResults(result.results);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="search-title">
      <div className="panel-heading">
        <span className="step-number">04</span>
        <div>
          <h2 id="search-title">{t("searchTitle")}</h2>
          <p>{t("searchDescription")}</p>
        </div>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSearch();
        }}
      >
        <label className="question-label" htmlFor="search-query">
          {t("searchLabel")}
        </label>

        <input
          id="search-query"
          className="search-input"
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("searchPlaceholder")}
          maxLength={MAX_QUERY_LENGTH}
          disabled={!documentId}
          // Unlike "disabled", this keeps the focus in the field.
          readOnly={loading}
        />

        <button
          className="ask-button"
          type="submit"
          disabled={!documentId || !query.trim() || loading}
        >
          {loading ? t("searching") : t("search")}
          {!loading && <span aria-hidden="true">⌕</span>}
        </button>
      </form>

      {error !== null && (
        <StatusMessage type="error">
          {getFriendlyErrorMessage(error, language, "searchFailed")}
        </StatusMessage>
      )}

      {results && results.length > 0 ? (
        <div className="panel-result">
          <SourceList t={t} label={t("searchResult")} sources={results} />
        </div>
      ) : (
        <p className="hint" role={loading || results ? "status" : undefined}>
          {loading
            ? t("searchLoading")
            : results
              ? t("searchNoResults")
              : documentId
                ? t("searchHint")
                : t("toolsSelectDocument")}
        </p>
      )}
    </section>
  );
}
