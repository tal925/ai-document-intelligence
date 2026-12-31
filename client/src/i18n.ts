export type Language = "he" | "en";

export const translations = {
  he: {
    brand: "DocuMind",
    status: "מערכת חכמה לניתוח מסמכים",
    language: "English",
    eyebrow: "המסמכים שלך, מובנים יותר",
    titleFirst: "מבינים את המסמכים שלך.",
    titleSecond: "שואלים שאלות חכמות יותר.",
    subtitle:
      "העלאת מסמך, היכרות עם התוכן וקבלת תשובות המבוססות על המידע החשוב שבו.",
    libraryTitle: "ספריית המסמכים",
    libraryDescription: "בחירת מסמך שנשמר בעבר",
    loadingDocuments: "טוען מסמכים שמורים...",
    noDocuments: "עדיין אין מסמכים שמורים. יש להעלות מסמך כדי להתחיל.",
    dateUnavailable: "התאריך אינו זמין",
    statusPending: "ממתין",
    statusProcessing: "בעיבוד",
    statusFailed: "נכשל",
    documentNotReady: "המסמך עדיין לא מוכן לשימוש.",
    delete: "מחיקה",
    deleting: "מוחק...",
    deleteConfirmation: 'האם למחוק את המסמך "{fileName}"?',
    retry: "ניסיון חוזר",
    uploadTitle: "העלאת מסמך",
    chooseDocument: "בחירת מסמך",
    supportedFiles: "PDF, DOCX, TXT, Markdown, CSV או XLSX · עד 5 MB",
    uploading: "מעלה ומאנדקס את המסמך...",
    uploadHint: "המסמך יעובד לצורך חיפוש ושאלות ותשובות.",
    indexedMessage: "המסמך אונדקס בהצלחה ({count} מקטעים).",
    unsupportedFile: "יש לבחור קובץ PDF, DOCX, TXT, Markdown, CSV או XLSX.",
    fileTooLarge: "הקובץ גדול מדי. הגודל המרבי הוא 5 MB.",
    textTooLong: "המסמך ארוך מדי. האורך המרבי הוא 100,000 תווים.",
    invalidFile: "לא ניתן לקרוא את הקובץ. ייתכן שהוא פגום או מוגן בסיסמה.",
    noExtractableText:
      "לא נמצא טקסט בקובץ. אם זה מסמך סרוק, יש להעלות גרסה שאפשר לסמן בה טקסט.",
    uploadFailed: "העלאת המסמך והאינדוקס שלו נכשלו.",
    previousVersionKept: "ההחלפה נכשלה. הגרסה הקודמת נשמרה.",

    duplicateTitle: "המסמך כבר קיים",
    duplicateDescription:
      'המסמך "{fileName}" כבר קיים ועודכן לאחרונה בתאריך {updatedAt}.',
    replaceDocument: "החלפת המסמך הקיים",
    saveAsNew: "שמירה כמסמך חדש",
    cancelUpload: "ביטול",

    questionTitle: "שאלות על המסמך",
    questionDescription: "מציאת תשובות בתוכן המסמך",
    yourQuestion: "השאלה שלך",
    questionPlaceholder: "מהם הנושאים המרכזיים במסמך?",
    ask: "שליחת השאלה",
    asking: "מחפש תשובה...",
    selectDocumentHint: "יש לבחור מסמך שמור או להעלות מסמך חדש לפני שאילת שאלה.",
    answerHint: "התשובות מבוססות על קטעים רלוונטיים מתוך המסמך.",
    answerHeading: "תשובה ומקורות",
    answerDescription: "תשובות AI המבוססות על תוכן המסמך",
    historyTitle: "היסטוריית שאלות",
    historyLoading: "טוען היסטוריית שאלות...",
    historyEmpty: "עדיין לא נשאלו שאלות על המסמך הזה.",
    historySelectHint: "בחירת שאלה תציג את התשובה והמקורות שלה.",
    findingAnswer: "מחפש תשובה...",
    findingAnswerDescription: "המערכת מחפשת במסמך ומכינה תשובה.",
    answer: "תשובה",
    sources: "מקורות רלוונטיים",
    source: "מקור",
    sourcePage: "עמוד {page}",
    sourcePages: "עמודים {page}–{lastPage}",
    sourceHeading: "כותרת: {heading}",
    sourceSheet: "גיליון: {sheet}",
    sourceRow: "שורה {row}",
    sourceRows: "שורות {row}–{lastRow}",
    similarity: "מידת דמיון",
    noSources: "לא נמצאו קטעי מקור רלוונטיים לשאלה.",
    summarySource: "הסיכום מבוסס על המסמך כולו.",
    unknownSource:
      "התקבל מקור רלוונטי, אך הממשק עדיין אינו מזהה את שדה הטקסט שלו.",
    emptyAnswer: "התשובה תופיע כאן",
    emptyAnswerDescription: "יש לבחור מסמך ולשאול שאלה כדי להתחיל.",

    toolsSelectDocument: "יש לבחור מסמך כדי להתחיל.",
    summaryTitle: "סיכום המסמך",
    summaryDescription: "הנקודות המרכזיות בקצרה",
    summarize: "יצירת סיכום",
    summarizing: "מסכם...",
    summaryLoading: "המערכת קוראת את המסמך ומכינה סיכום.",
    summaryHint: "הסיכום ייווצר מתוכן המסמך שנבחר.",
    summaryFailed: "יצירת הסיכום נכשלה.",
    searchTitle: "חיפוש במסמך",
    searchDescription: "מציאת קטעים לפי משמעות, ולא רק לפי מילים",
    searchLabel: "מה לחפש?",
    searchPlaceholder: "לדוגמה: תנאי ביטול",
    search: "חיפוש",
    searching: "מחפש...",
    searchLoading: "המערכת מחפשת קטעים מתאימים.",
    searchHint: "יוצגו הקטעים המתאימים ביותר, עם מידת הדמיון שלהם.",
    searchNoResults: "לא נמצאו קטעים מתאימים. אפשר לנסות ניסוח אחר.",
    searchResult: "קטע",
    searchFailed: "החיפוש נכשל.",
    documentDeleted: "המסמך נמחק.",
    historyFailed: "טעינת היסטוריית השאלות נכשלה.",
    askFailed: "קבלת התשובה נכשלה.",
    deleteFailed: "מחיקת המסמך נכשלה.",
    loadFailed: "טעינת המסמכים השמורים נכשלה.",
    networkError: "לא ניתן להתחבר לשרת. יש לבדוק את החיבור ולנסות שוב.",
    aiQuotaExceeded:
      "מכסת השימוש בשירות ה-AI הסתיימה כרגע. אפשר לנסות שוב מאוחר יותר.",
    aiUnavailable: "שירות ה-AI אינו זמין כרגע. אפשר לנסות שוב בעוד כמה דקות.",
    rateLimited: "נשלחו יותר מדי בקשות. אפשר לנסות שוב בעוד דקה.",
    selectedDocument: "נבחר מסמך שמור: {fileName}",
    footer: "מופעל באמצעות Gemini · יצירת תשובות מבוססת אחזור (RAG)",
  },

  en: {
    brand: "DocuMind",
    status: "AI Document Intelligence",
    language: "עברית",
    eyebrow: "YOUR DOCUMENTS, UNDERSTOOD",
    titleFirst: "Understand your documents.",
    titleSecond: "Ask better questions.",
    subtitle:
      "Upload a document, explore its content, and get answers grounded in the information that matters.",
    libraryTitle: "Saved documents",
    libraryDescription: "Select a previously indexed document",
    loadingDocuments: "Loading saved documents...",
    noDocuments: "No saved documents yet. Upload a document to get started.",
    dateUnavailable: "Date unavailable",
    statusPending: "Pending",
    statusProcessing: "Processing",
    statusFailed: "Failed",
    documentNotReady: "The document is not ready to use yet.",
    delete: "Delete",
    deleting: "Deleting...",
    deleteConfirmation: 'Are you sure you want to delete "{fileName}"?',
    retry: "Retry",
    uploadTitle: "Upload a document",
    chooseDocument: "Choose a document",
    supportedFiles: "PDF, DOCX, TXT, Markdown, CSV, or XLSX · Maximum 5 MB",
    uploading: "Uploading and indexing your document...",
    uploadHint: "Your document will be processed for searching and Q&A.",
    indexedMessage: "Document indexed successfully ({count} chunks).",
    unsupportedFile:
      "Please select a PDF, DOCX, TXT, Markdown, CSV, or XLSX file.",
    fileTooLarge: "The file is too large. Maximum file size is 5 MB.",
    textTooLong:
      "The document is too long. Maximum length is 100,000 characters.",
    invalidFile:
      "The file could not be read. It may be damaged or password-protected.",
    noExtractableText:
      "No text was found in the file. If it is a scanned document, upload a version with selectable text.",
    uploadFailed: "Failed to upload and index the document.",
    previousVersionKept:
      "The document was not replaced. The previous version was kept.",

    duplicateTitle: "Document already exists",
    duplicateDescription:
      'A document named "{fileName}" already exists and was last updated on {updatedAt}.',
    replaceDocument: "Replace existing document",
    saveAsNew: "Save as a new document",
    cancelUpload: "Cancel",

    questionTitle: "Ask your document",
    questionDescription: "Find answers in your content",
    yourQuestion: "Your question",
    questionPlaceholder: "What are the main points in this document?",
    ask: "Ask a question",
    asking: "Finding an answer...",
    selectDocumentHint:
      "Select a saved document or upload a new one before asking a question.",
    answerHint:
      "Answers are generated from relevant passages in your document.",
    answerHeading: "Answer & sources",
    answerDescription: "AI-generated answers grounded in your document",
    historyTitle: "Question history",
    historyLoading: "Loading question history...",
    historyEmpty: "No questions have been asked about this document yet.",
    historySelectHint: "Select a question to view its answer and sources.",
    findingAnswer: "Finding an answer...",
    findingAnswerDescription:
      "The AI is searching your document and preparing a response.",
    answer: "Answer",
    sources: "Relevant sources",
    source: "Source",
    sourcePage: "Page {page}",
    sourcePages: "Pages {page}–{lastPage}",
    sourceHeading: "Heading: {heading}",
    sourceSheet: "Sheet: {sheet}",
    sourceRow: "Row {row}",
    sourceRows: "Rows {row}–{lastRow}",
    similarity: "Similarity",
    noSources: "No relevant source passages were found for this question.",
    summarySource: "This summary is based on the whole document.",
    unknownSource:
      "A relevant source passage was returned, but its text field is not recognized by the UI yet.",
    emptyAnswer: "Your answer will appear here",
    emptyAnswerDescription:
      "Upload a document and ask a question to get started.",

    toolsSelectDocument: "Select a document to get started.",
    summaryTitle: "Document summary",
    summaryDescription: "The main points in brief",
    summarize: "Create summary",
    summarizing: "Summarizing...",
    summaryLoading: "The AI is reading the document and preparing a summary.",
    summaryHint: "The summary is created from the selected document.",
    summaryFailed: "Failed to create the summary.",
    searchTitle: "Search the document",
    searchDescription: "Find passages by meaning, not just by words",
    searchLabel: "What are you looking for?",
    searchPlaceholder: "For example: cancellation terms",
    search: "Search",
    searching: "Searching...",
    searchLoading: "Looking for matching passages.",
    searchHint: "The best matching passages are shown with their similarity.",
    searchNoResults: "No matching passages were found. Try different wording.",
    searchResult: "Passage",
    searchFailed: "The search failed.",
    documentDeleted: "The document was deleted.",
    historyFailed: "Failed to load the question history.",
    askFailed: "Failed to get an answer.",
    deleteFailed: "Failed to delete the saved document.",
    loadFailed: "Failed to load saved documents.",
    networkError:
      "Unable to connect to the server. Check your connection and try again.",
    aiQuotaExceeded:
      "The AI service usage quota has been reached. Please try again later.",
    aiUnavailable:
      "The AI service is temporarily unavailable. Please try again in a few minutes.",
    rateLimited: "Too many requests. Please try again in a minute.",
    selectedDocument: "Selected saved document: {fileName}",
    footer: "Powered by Gemini · Retrieval-Augmented Generation",
  },
} as const;

export type TranslationKey = keyof typeof translations.en;

export type Translate = (
  key: TranslationKey,
  values?: Record<string, string | number>,
) => string;

export function translate(language: Language, key: TranslationKey): string {
  return translations[language][key];
}

export function getLocale(language: Language): string {
  return language === "he" ? "he-IL" : "en-US";
}

export function formatDate(value: string, language: Language): string {
  return Number.isNaN(Date.parse(value))
    ? translate(language, "dateUnavailable")
    : new Date(value).toLocaleDateString(getLocale(language));
}
