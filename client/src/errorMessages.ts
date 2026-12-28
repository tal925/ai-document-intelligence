import { translate, type Language, type TranslationKey } from "./i18n.js";
import { ApiError } from "./services/documentApi.js";

const ERROR_MESSAGE_KEYS = new Map<string, TranslationKey>([
  ["AI_QUOTA_EXCEEDED", "aiQuotaExceeded"],
  ["AI_UNAVAILABLE", "aiUnavailable"],
  ["RATE_LIMITED", "rateLimited"],
  ["UNSUPPORTED_FILE_TYPE", "unsupportedFile"],
  ["INVALID_FILE", "invalidFile"],
  ["NO_EXTRACTABLE_TEXT", "noExtractableText"],
  ["FILE_TOO_LARGE", "fileTooLarge"],
  ["TEXT_TOO_LONG", "textTooLong"],
  ["DOCUMENT_NOT_READY", "documentNotReady"],
]);

export function getErrorMessageKey(
  error: unknown,
  fallbackKey: TranslationKey,
): TranslationKey {
  if (error instanceof ApiError && error.code) {
    const messageKey = ERROR_MESSAGE_KEYS.get(error.code);

    if (messageKey) {
      return messageKey;
    }
  }

  if (error instanceof TypeError) {
    return "networkError";
  }

  return fallbackKey;
}

export function getFriendlyErrorMessage(
  error: unknown,
  language: Language,
  fallbackKey: TranslationKey,
): string {
  return translate(language, getErrorMessageKey(error, fallbackKey));
}
