import type { ReactNode } from "react";
import type { Translate } from "../i18n.js";
import type { AskDocumentResponse } from "../services/documentApi.js";
import { SourceList } from "./SourceList.js";

interface AnswerPanelProps {
  t: Translate;
  asking: boolean;
  result: AskDocumentResponse | null;
  children?: ReactNode;
}

export function AnswerPanel({
  t,
  asking,
  result,
  children,
}: AnswerPanelProps) {
  return (
    <section className="answer-panel">
      <div className="answer-heading">
        <span className="answer-icon" aria-hidden="true">
          ✦
        </span>

        <div>
          <h2>{t("answerHeading")}</h2>
          <p>{t("answerDescription")}</p>
        </div>
      </div>

      {children}

      {asking ? (
        <div className="empty-state" role="status">
          <strong>{t("findingAnswer")}</strong>
          <p>{t("findingAnswerDescription")}</p>
        </div>
      ) : result ? (
        <div className="answer-content">
          <h3>{t("answer")}</h3>
          <p className="answer-text" dir="auto">
            {result.answer}
          </p>

          <h3>{t("sources")}</h3>

          {result.sources.length > 0 ? (
            <SourceList t={t} label={t("source")} sources={result.sources} />
          ) : (
            <p className="hint">
              {t(result.isSummary ? "summarySource" : "noSources")}
            </p>
          )}
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-icon" aria-hidden="true">
            ◇
          </div>

          <strong>{t("emptyAnswer")}</strong>
          <p>{t("emptyAnswerDescription")}</p>
        </div>
      )}
    </section>
  );
}
