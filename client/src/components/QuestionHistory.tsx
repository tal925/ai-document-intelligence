import { getLocale, type Language, type Translate } from "../i18n.js";
import type { QuestionHistoryItem } from "../services/documentApi.js";
import { StatusMessage } from "./StatusMessage.js";

interface QuestionHistoryProps {
  t: Translate;
  language: Language;
  items: QuestionHistoryItem[];
  loading: boolean;
  error: string;
  isOpen: boolean;
  selectedItemId: string;
  onToggle: () => void;
  onSelect: (item: QuestionHistoryItem) => void;
}

export function QuestionHistory({
  t,
  language,
  items,
  loading,
  error,
  isOpen,
  selectedItemId,
  onToggle,
  onSelect,
}: QuestionHistoryProps) {
  return (
    <div className="question-history">
      <button
        type="button"
        className="history-toggle"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls="question-history-list"
      >
        <span>{t("historyTitle")}</span>

        <span className="history-toggle-details">
          {items.length > 0 && (
            <span className="history-count">{items.length}</span>
          )}
          <span className="history-arrow">{isOpen ? "▲" : "▼"}</span>
        </span>
      </button>

      {/* Shown even when the list is closed. */}
      {error && <StatusMessage type="error">{error}</StatusMessage>}

      {isOpen && !error && (
        <div id="question-history-list">
          {loading ? (
            <p className="hint">{t("historyLoading")}</p>
          ) : items.length === 0 ? (
            <p className="hint">{t("historyEmpty")}</p>
          ) : (
            <>
              <p className="hint">{t("historySelectHint")}</p>

              <div className="history-list">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`history-item ${
                      selectedItemId === item.id ? "selected" : ""
                    }`}
                    aria-pressed={selectedItemId === item.id}
                    onClick={() => onSelect(item)}
                  >
                    <span>{item.question}</span>
                    <time dateTime={item.createdAt}>
                      {new Date(item.createdAt).toLocaleString(
                        getLocale(language),
                      )}
                    </time>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
