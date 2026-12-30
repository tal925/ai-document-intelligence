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

function getSourceLocation(t: Translate, source: DocumentSource): string {
  const { page, lastPage, heading, sheet, row, lastRow } = source;

  if (row !== undefined) {
    const rows =
      lastRow !== undefined
        ? t("sourceRows", { row, lastRow })
        : t("sourceRow", { row });

    return sheet ? `${t("sourceSheet", { sheet })} · ${rows}` : rows;
  }

  if (page !== undefined) {
    return lastPage !== undefined
      ? t("sourcePages", { page, lastPage })
      : t("sourcePage", { page });
  }

  return heading ? t("sourceHeading", { heading }) : "";
}

interface SourceListProps {
  t: Translate;
  label: string;
  sources: DocumentSource[];
}

export function SourceList({ t, label, sources }: SourceListProps) {
  return (
    <div className="sources-list">
      {sources.map((source, index) => {
        const sourceText = getSourceText(source);
        const score = getSourceScore(source);
        const location = getSourceLocation(t, source);

        return (
          <article className="source-item" key={index}>
            <div className="source-title">
              <strong>
                {label} {index + 1}
                {location && <bdi> · {location}</bdi>}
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
