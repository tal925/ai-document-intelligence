import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  askDocument,
  deleteDocument,
  getDocumentHistory,
  indexDocument,
  listDocuments,
} from "./services/documentApi.js";
import type {
  AskDocumentResponse,
  DocumentSummary,
  QuestionHistoryItem,
} from "./services/documentApi.js";
import { AnswerPanel } from "./components/AnswerPanel.js";
import { AppHeader } from "./components/AppHeader.js";
import { DocumentLibrary } from "./components/DocumentLibrary.js";
import { DocumentUpload } from "./components/DocumentUpload.js";
import { DuplicateDialog } from "./components/DuplicateDialog.js";
import { QuestionHistory } from "./components/QuestionHistory.js";
import { QuestionPanel } from "./components/QuestionPanel.js";
import { SearchPanel } from "./components/SearchPanel.js";
import { SummaryPanel } from "./components/SummaryPanel.js";
import { getErrorMessageKey } from "./errorMessages.js";
import {
  translate,
  type Language,
  type Translate,
  type TranslationKey,
} from "./i18n.js";
import "./App.css";

const SUPPORTED_EXTENSIONS = [".pdf", ".txt", ".md", ".docx"];
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const STATUS_REFRESH_INTERVAL = 3_000;

function isSupportedFile(file: File): boolean {
  const fileName = file.name.toLowerCase();

  return SUPPORTED_EXTENSIONS.some((extension) => fileName.endsWith(extension));
}

function App() {
  const [language, setLanguage] = useState<Language>("he");

  const t = useCallback<Translate>(
    (key, values) => {
      let result = translate(language, key);

      if (values) {
        for (const [placeholder, value] of Object.entries(values)) {
          // A function keeps "$" characters in file names as they are.
          result = result.replace(`{${placeholder}}`, () => String(value));
        }
      }

      return result;
    },
    [language],
  );

  const [question, setQuestion] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentId, setDocumentId] = useState("");
  const [selectedFileName, setSelectedFileName] = useState("");
  const [answerResult, setAnswerResult] = useState<AskDocumentResponse | null>(
    null,
  );
  const [questionHistory, setQuestionHistory] = useState<QuestionHistoryItem[]>(
    [],
  );
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [selectedHistoryItemId, setSelectedHistoryItemId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [asking, setAsking] = useState(false);

  // Each action has its own messages, shown next to it. Only translation keys
  // are stored, so the messages follow the selected language.
  const [uploadErrors, setUploadErrors] = useState<TranslationKey[]>([]);
  const [indexedChunks, setIndexedChunks] = useState<number | null>(null);
  const [askError, setAskError] = useState<TranslationKey | "">("");
  const [historyError, setHistoryError] = useState<TranslationKey | "">("");
  const [libraryError, setLibraryError] = useState<TranslationKey | "">("");
  const [librarySuccess, setLibrarySuccess] = useState<TranslationKey | "">("");

  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loadingDocuments, setLoadingDocuments] = useState(true);
  const [deletingDocumentId, setDeletingDocumentId] = useState("");
  const [pendingDuplicate, setPendingDuplicate] = useState<{
    file: File;
    document: DocumentSummary;
  } | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const askingRef = useRef(false);
  const historyRequestRef = useRef(0);

  async function refreshDocuments() {
    setLibraryError("");

    try {
      const result = await listDocuments();
      setDocuments(result.documents);
    } catch (err) {
      setLibraryError(getErrorMessageKey(err, "loadFailed"));
    }
  }

  async function loadDocumentHistory(selectedDocumentId: string) {
    const requestId = ++historyRequestRef.current;

    setLoadingHistory(true);
    setHistoryError("");
    setQuestionHistory([]);
    setSelectedHistoryItemId("");

    try {
      const result = await getDocumentHistory(selectedDocumentId);

      if (requestId === historyRequestRef.current) {
        setQuestionHistory(result.history);
      }
    } catch (err) {
      if (requestId === historyRequestRef.current) {
        setHistoryError(getErrorMessageKey(err, "historyFailed"));
      }
    } finally {
      if (requestId === historyRequestRef.current) {
        setLoadingHistory(false);
      }
    }
  }

  useEffect(() => {
    let active = true;

    async function loadDocuments() {
      setLoadingDocuments(true);

      try {
        const result = await listDocuments();

        if (active) {
          setDocuments(result.documents);
          setLibraryError("");
        }
      } catch (err) {
        if (active) {
          setLibraryError(getErrorMessageKey(err, "loadFailed"));
        }
      } finally {
        if (active) {
          setLoadingDocuments(false);
        }
      }
    }

    void loadDocuments();

    return () => {
      active = false;
    };
  }, []);

  // Refresh the list while the server is still processing a document.
  useEffect(() => {
    const hasUnfinishedDocument = documents.some(
      ({ status }) => status === "pending" || status === "processing",
    );

    if (!hasUnfinishedDocument || uploading || deletingDocumentId) return;

    let active = true;

    const timer = setTimeout(async () => {
      try {
        const result = await listDocuments();
        if (active) setDocuments(result.documents);
      } catch (err) {
        if (active) {
          setLibraryError(getErrorMessageKey(err, "loadFailed"));
        }
      }
    }, STATUS_REFRESH_INTERVAL);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [documents, uploading, deletingDocumentId]);

  function handleSelectDocument(document: DocumentSummary) {
    setDocumentId(document.id);
    setSelectedFile(null);
    setQuestion("");
    setAnswerResult(null);
    setUploadErrors([]);
    setIndexedChunks(null);
    setAskError("");
    setLibrarySuccess("");
    setSelectedFileName(document.fileName);
    void loadDocumentHistory(document.id);
  }

  async function handleDeleteDocument(document: DocumentSummary) {
    const confirmed = window.confirm(
      t("deleteConfirmation", { fileName: document.fileName }),
    );

    if (!confirmed) {
      return;
    }

    setLibraryError("");
    setLibrarySuccess("");
    setUploadErrors([]);
    setDeletingDocumentId(document.id);

    try {
      await deleteDocument(document.id);

      setDocuments((currentDocuments) =>
        currentDocuments.filter((item) => item.id !== document.id),
      );

      if (documentId === document.id) {
        historyRequestRef.current++;
        setQuestionHistory([]);
        setSelectedHistoryItemId("");
        setLoadingHistory(false);
        setDocumentId("");
        setSelectedFile(null);
        setQuestion("");
        setAnswerResult(null);
        setSelectedFileName("");
        setIndexedChunks(null);
        setAskError("");
        setHistoryError("");
      }

      setLibrarySuccess("documentDeleted");
    } catch (err) {
      setLibraryError(getErrorMessageKey(err, "deleteFailed"));
    } finally {
      setDeletingDocumentId("");
    }
  }

  async function uploadFile(file: File, documentToReplace?: DocumentSummary) {
    setUploadErrors([]);
    setIndexedChunks(null);
    setAskError("");
    setHistoryError("");
    setLibrarySuccess("");
    historyRequestRef.current++;
    setQuestionHistory([]);
    setSelectedHistoryItemId("");
    setLoadingHistory(false);
    setAnswerResult(null);
    setDocumentId("");
    setSelectedFileName("");
    setSelectedFile(file);
    setUploading(true);

    try {
      const result = await indexDocument(file, documentToReplace?.id);

      setDocumentId(result.documentId);
      await loadDocumentHistory(result.documentId);
      setIndexedChunks(result.chunksCount);
    } catch (err) {
      const errors = [getErrorMessageKey(err, "uploadFailed")];

      // Return to the previous version only when the server confirmed the
      // failure. A network error, or a 502 from the development proxy, does not
      // tell whether the document changed.
      if (
        documentToReplace?.status === "completed" &&
        err instanceof ApiError &&
        err.status !== 404 &&
        err.status !== 502
      ) {
        setSelectedFile(null);
        setDocumentId(documentToReplace.id);
        await loadDocumentHistory(documentToReplace.id);
        errors.push("previousVersionKept");
      }

      setUploadErrors(errors);
    } finally {
      // A failed document is also saved, so refresh the list in both cases.
      await refreshDocuments();
      setUploading(false);
    }
  }

  async function handleFileChange(file: File | undefined) {
    if (!file) return;

    setUploadErrors([]);
    setIndexedChunks(null);

    if (!isSupportedFile(file)) {
      setUploadErrors(["unsupportedFile"]);
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setUploadErrors(["fileTooLarge"]);
      return;
    }

    const sameNameDocuments = documents.filter(
      (document) =>
        document.fileName.trim().toLowerCase() ===
        file.name.trim().toLowerCase(),
    );

    // Prefer the usable document over a failed copy with the same name.
    const duplicate =
      sameNameDocuments.find((document) => document.status === "completed") ??
      sameNameDocuments[0];

    if (duplicate) {
      setPendingDuplicate({ file, document: duplicate });
      return;
    }

    await uploadFile(file);
  }

  async function handleReplaceDocument() {
    if (!pendingDuplicate) return;

    const { file, document } = pendingDuplicate;
    setPendingDuplicate(null);

    await uploadFile(file, document);
  }

  async function handleSaveAsNew() {
    if (!pendingDuplicate) return;

    const { file } = pendingDuplicate;
    setPendingDuplicate(null);

    await uploadFile(file);
  }

  function handleCancelUpload() {
    setPendingDuplicate(null);
  }

  async function handleAsk() {
    if (!documentId || !question.trim() || askingRef.current) {
      return;
    }

    askingRef.current = true;
    setAskError("");
    setAnswerResult(null);
    setAsking(true);

    try {
      const result = await askDocument(documentId, question.trim());
      setAnswerResult(result);
      await loadDocumentHistory(documentId);
    } catch (err) {
      setAskError(getErrorMessageKey(err, "askFailed"));
    } finally {
      askingRef.current = false;
      setAsking(false);
    }
  }

  function handleSelectHistoryItem(item: QuestionHistoryItem) {
    if (!documentId) return;

    setSelectedHistoryItemId(item.id);

    setAnswerResult({
      success: true,
      documentId,
      question: item.question,
      answer: item.answer,
      sources: item.sources,
    });
  }

  return (
    <div
      className="app"
      lang={language}
      dir={language === "he" ? "rtl" : "ltr"}
    >
      <AppHeader
        t={t}
        language={language}
        onToggleLanguage={() =>
          setLanguage((current) => (current === "he" ? "en" : "he"))
        }
      />

      <main className="main-content">
        <section className="intro">
          <p className="eyebrow">{t("eyebrow")}</p>

          <h1>
            {t("titleFirst")}
            <br />
            <span>{t("titleSecond")}</span>
          </h1>

          <p className="subtitle">{t("subtitle")}</p>
        </section>

        <section className="workspace">
          {/* Documents */}
          <div className="panel documents-panel">
            <div className="panel-heading">
              <span className="step-number">01</span>
              <div>
                <h2>{t("libraryTitle")}</h2>
                <p>{t("libraryDescription")}</p>
              </div>
            </div>

            <DocumentLibrary
              t={t}
              language={language}
              documents={documents}
              loading={loadingDocuments}
              error={libraryError && t(libraryError)}
              successMessage={librarySuccess && t(librarySuccess)}
              selectedDocumentId={documentId}
              deletingDocumentId={deletingDocumentId}
              disabled={uploading || asking || Boolean(deletingDocumentId)}
              onSelect={handleSelectDocument}
              onDelete={(document) => void handleDeleteDocument(document)}
              onRetry={() => void refreshDocuments()}
            />

            <DocumentUpload
              t={t}
              selectedFile={selectedFile}
              uploading={uploading}
              disabled={uploading || asking}
              message={
                selectedFileName &&
                t("selectedDocument", { fileName: selectedFileName })
              }
              error={uploadErrors.map((key) => t(key)).join(" ")}
              successMessage={
                indexedChunks === null
                  ? ""
                  : t("indexedMessage", { count: indexedChunks })
              }
              onFileChange={(file) => void handleFileChange(file)}
            />

            {pendingDuplicate && (
              <DuplicateDialog
                t={t}
                language={language}
                file={pendingDuplicate.file}
                document={pendingDuplicate.document}
                onReplace={() => void handleReplaceDocument()}
                onSaveAsNew={() => void handleSaveAsNew()}
                onCancel={handleCancelUpload}
              />
            )}
          </div>

          {/* Questions */}
          <QuestionPanel
            t={t}
            question={question}
            hasDocument={Boolean(documentId)}
            asking={asking}
            error={askError && t(askError)}
            onQuestionChange={setQuestion}
            onAsk={() => void handleAsk()}
          />

          {/* Answers */}
          <AnswerPanel t={t} asking={asking} result={answerResult}>
            {documentId && (
              <QuestionHistory
                t={t}
                language={language}
                items={questionHistory}
                loading={loadingHistory}
                error={historyError && t(historyError)}
                isOpen={isHistoryOpen}
                selectedItemId={selectedHistoryItemId}
                onToggle={() => setIsHistoryOpen((open) => !open)}
                onSelect={handleSelectHistoryItem}
              />
            )}
          </AnswerPanel>
        </section>

        {/* The keys clear both panels when another document is selected. */}
        <div className="workspace tools-workspace">
          <SummaryPanel
            key={`summary-${documentId}`}
            t={t}
            language={language}
            documentId={documentId}
          />

          <SearchPanel
            key={`search-${documentId}`}
            t={t}
            language={language}
            documentId={documentId}
          />
        </div>

        <footer>
          <span>{t("brand")}</span>
          <span>{t("footer")}</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
