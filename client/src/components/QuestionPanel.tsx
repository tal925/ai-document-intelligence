import type { Translate } from "../i18n.js";
import { StatusMessage } from "./StatusMessage.js";

interface QuestionPanelProps {
  t: Translate;
  question: string;
  hasDocument: boolean;
  asking: boolean;
  error: string;
  onQuestionChange: (question: string) => void;
  onAsk: () => void;
}

export function QuestionPanel({
  t,
  question,
  hasDocument,
  asking,
  error,
  onQuestionChange,
  onAsk,
}: QuestionPanelProps) {
  return (
    <div className="panel question-panel">
      <div className="panel-heading">
        <span className="step-number">02</span>
        <div>
          <h2>{t("questionTitle")}</h2>
          <p>{t("questionDescription")}</p>
        </div>
      </div>

      <label className="question-label" htmlFor="question">
        {t("yourQuestion")}
      </label>

      <textarea
        id="question"
        dir={question ? "auto" : undefined}
        value={question}
        onChange={(event) => onQuestionChange(event.target.value)}
        placeholder={t("questionPlaceholder")}
        rows={5}
        disabled={!hasDocument || asking}
      />

      <button
        className="ask-button"
        type="button"
        disabled={!hasDocument || !question.trim() || asking}
        onClick={onAsk}
      >
        {asking ? t("asking") : t("ask")}
        {!asking && <span aria-hidden="true">↗</span>}
      </button>

      {error && <StatusMessage type="error">{error}</StatusMessage>}

      <p className="hint">
        {!hasDocument ? t("selectDocumentHint") : t("answerHint")}
      </p>
    </div>
  );
}
