import type { Language, Translate } from "../i18n.js";

interface AppHeaderProps {
  t: Translate;
  language: Language;
  onToggleLanguage: () => void;
}

export function AppHeader({ t, language, onToggleLanguage }: AppHeaderProps) {
  return (
    <header className="topbar">
      <a className="brand" href="/">
        <span className="brand-icon" aria-hidden="true">
          D
        </span>
        <span>{t("brand")}</span>
      </a>

      <div className="header-actions">
        <span className="status">
          <span className="status-dot" aria-hidden="true" />
          {t("status")}
        </span>

        <button
          className="language-button"
          type="button"
          onClick={onToggleLanguage}
          aria-label={language === "he" ? "Switch to English" : "החלפה לעברית"}
        >
          {t("language")}
        </button>
      </div>
    </header>
  );
}
