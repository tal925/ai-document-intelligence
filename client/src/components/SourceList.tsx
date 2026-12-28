import type { Translate } from "../i18n.js";
import type { DocumentSource } from "../services/documentApi.js";

function getSourceText(source: DocumentSource): string {
  for (const key of ["content", "text", "chunk", "snippet"]) {
    const value = source[key];

    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }

  return "";
}

function getSourceScore(source: DocumentSource): number | undefined {
  const value = source.score ?? source.similarity;
  return typeof value === "number" ? value : undefined;
}

interface SourceListProps {
  t: Translate;
  // The title of each item, followed by its number.
  label: string;
  sources: DocumentSource[];
}

export function SourceList({ t, label, sources }: SourceListProps) {
  return (
    <div className="sources-list">
      {sources.map((source, index) => {
        const sourceText = getSourceText(source);
        const score = getSourceScore(source);

        return (
          <article className="source-item" key={index}>
            <div className="source-title">
              <strong>
                {label} {index + 1}
              </strong>

              {score !== undefined && (
                <span>
                  {t("similarity")}: {(score * 100).toFixed(1)}%
                </span>
              )}
            </div>

            <p dir="auto">{sourceText || t("unknownSource")}</p>
          </article>
        );
      })}
    </div>
  );
}
