// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import App from "./App.js";
import * as documentApi from "./services/documentApi.js";

vi.mock("./services/documentApi.js", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code?: string;

    constructor(message: string, status: number, code?: string) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
    }
  },
  askDocument: vi.fn(),
  deleteDocument: vi.fn(),
  getDocumentHistory: vi.fn(),
  indexDocument: vi.fn(),
  listDocuments: vi.fn(),
  searchDocument: vi.fn(),
  summarizeDocument: vi.fn(),
}));

function renderAppInEnglish() {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: /switch to english/i }));
}

describe("App", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [],
    });

    vi.mocked(documentApi.deleteDocument).mockResolvedValue(undefined);

    vi.mocked(documentApi.getDocumentHistory).mockResolvedValue({
      success: true,
      history: [],
    });

    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows an error when an unsupported file is selected", async () => {
    renderAppInEnglish();

    await screen.findByText(/no saved documents yet/i);

    const fileInput = screen.getByLabelText(/choose a document/i);
    const file = new File(["hello"], "slides.pptx", {
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    });

    fireEvent.change(fileInput, {
      target: { files: [file] },
    });

    expect(screen.getByRole("alert").textContent).toContain(
      "Please select a PDF, DOCX, TXT, Markdown, CSV, or XLSX file.",
    );
    expect(documentApi.indexDocument).not.toHaveBeenCalled();
  });

  it.each([
    {
      fileName: "notes.txt",
      contentType: "text/plain",
      content: "Plain text document",
    },
    {
      fileName: "notes.md",
      contentType: "text/markdown",
      content: "# Markdown document",
    },
    {
      fileName: "notes.docx",
      contentType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      content: "DOCX document",
    },
    {
      fileName: "table.csv",
      contentType: "text/csv",
      content: "name,city",
    },
    {
      fileName: "table.xlsx",
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      content: "XLSX workbook",
    },
  ])(
    "indexes the supported file $fileName",
    async ({ fileName, contentType, content }) => {
      vi.mocked(documentApi.indexDocument).mockResolvedValue({
        success: true,
        documentId: "document-123",
        message: "Document indexed successfully",
        chunksCount: 2,
      });

      renderAppInEnglish();

      await screen.findByText(/no saved documents yet/i);

      const fileInput = screen.getByLabelText(/choose a document/i);
      const file = new File([content], fileName, {
        type: contentType,
      });

      fireEvent.change(fileInput, {
        target: { files: [file] },
      });

      expect(
        await screen.findByText("Document indexed successfully (2 chunks)."),
      ).toBeInTheDocument();

      expect(documentApi.indexDocument).toHaveBeenCalledWith(file, undefined);
    },
  );

  it("shows a loading message while a document is being uploaded and indexed", async () => {
    let resolveUpload!: (value: {
      success: true;
      documentId: string;
      message: string;
      chunksCount: number;
    }) => void;

    vi.mocked(documentApi.indexDocument).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpload = resolve;
        }),
    );

    renderAppInEnglish();

    await screen.findByText(/no saved documents yet/i);

    const file = new File(["Document content"], "notes.txt", {
      type: "text/plain",
    });

    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: { files: [file] },
    });

    expect(
      screen.getByText("Uploading and indexing your document..."),
    ).toBeInTheDocument();

    expect(document.querySelector('input[type="file"]')).toBeDisabled();

    resolveUpload({
      success: true,
      documentId: "document-123",
      message: "Document indexed successfully",
      chunksCount: 2,
    });

    expect(
      await screen.findByText("Document indexed successfully (2 chunks)."),
    ).toBeInTheDocument();
  });

  it("shows an error when the file exceeds 5 MB", async () => {
    renderAppInEnglish();

    await screen.findByText(/no saved documents yet/i);

    const file = new File(
      [new Uint8Array(5 * 1024 * 1024 + 1)],
      "large-document.pdf",
      { type: "application/pdf" },
    );

    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: { files: [file] },
    });

    expect(screen.getByRole("alert").textContent).toContain(
      "The file is too large. Maximum file size is 5 MB.",
    );
    expect(documentApi.indexDocument).not.toHaveBeenCalled();
  });

  it("indexes a PDF and displays an answer with its source", async () => {
    vi.mocked(documentApi.indexDocument).mockResolvedValue({
      success: true,
      documentId: "document-123",
      message: "Document indexed successfully",
      chunksCount: 2,
    });

    vi.mocked(documentApi.askDocument).mockResolvedValue({
      success: true,
      documentId: "document-123",
      question: "What is the main point?",
      answer: "The document explains task management.",
      sources: [
        {
          content: "The system creates and assigns tasks.",
          score: 0.85,
        },
      ],
    });

    renderAppInEnglish();

    const file = new File(["PDF test content"], "document.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: { files: [file] },
    });

    expect(
      await screen.findByText("Document indexed successfully (2 chunks)."),
    ).toBeInTheDocument();

    expect(documentApi.indexDocument).toHaveBeenCalledWith(file, undefined);

    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "What is the main point?" },
    });

    fireEvent.click(screen.getByRole("button", { name: /ask a question/i }));

    expect(
      await screen.findByText("The document explains task management."),
    ).toBeInTheDocument();

    expect(
      screen.getByText("The system creates and assigns tasks."),
    ).toBeInTheDocument();

    expect(screen.getByText("Similarity: 85.0%")).toBeInTheDocument();

    expect(documentApi.askDocument).toHaveBeenCalledWith(
      "document-123",
      "What is the main point?",
    );
  });

  it("shows an error when document indexing fails", async () => {
    vi.mocked(documentApi.indexDocument).mockRejectedValue(
      new Error("Failed to upload document"),
    );

    renderAppInEnglish();

    const file = new File(["PDF test content"], "document.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: { files: [file] },
    });

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Failed to upload and index the document.",
    );
  });

  it.each([
    ["UNSUPPORTED_FILE_TYPE", /please select a pdf, docx, txt, markdown/i],
    ["INVALID_FILE", /file could not be read/i],
    ["NO_EXTRACTABLE_TEXT", /no text was found in the file/i],
    ["FILE_TOO_LARGE", /file is too large/i],
    ["TEXT_TOO_LONG", /document is too long/i],
    ["RATE_LIMITED", /too many requests/i],
    ["AI_UNAVAILABLE", /ai service is temporarily unavailable/i],
    ["AI_QUOTA_EXCEEDED", /usage quota has been reached/i],
  ])("shows a specific message for the %s error", async (code, message) => {
    vi.mocked(documentApi.indexDocument).mockRejectedValue(
      new documentApi.ApiError("Server error", 400, code),
    );

    renderAppInEnglish();
    await screen.findByText(/no saved documents yet/i);

    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: {
        files: [new File(["%PDF"], "file.pdf", { type: "application/pdf" })],
      },
    });

    expect((await screen.findByRole("alert")).textContent).toMatch(message);
  });

  it("shows an error when asking a question fails", async () => {
    vi.mocked(documentApi.indexDocument).mockResolvedValue({
      success: true,
      documentId: "document-123",
      message: "Document indexed successfully",
      chunksCount: 2,
    });

    vi.mocked(documentApi.askDocument).mockRejectedValue(
      new Error("Failed to get an answer."),
    );

    renderAppInEnglish();

    const file = new File(["PDF test content"], "document.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: { files: [file] },
    });

    expect(
      await screen.findByText("Document indexed successfully (2 chunks)."),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "What is the main point?" },
    });

    fireEvent.click(screen.getByRole("button", { name: /ask a question/i }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Failed to get an answer.",
    );

    expect(documentApi.askDocument).toHaveBeenCalledWith(
      "document-123",
      "What is the main point?",
    );
  });

  it("disables file selection while a question is being answered", async () => {
    vi.mocked(documentApi.indexDocument).mockResolvedValue({
      success: true,
      documentId: "document-123",
      message: "Document indexed successfully",
      chunksCount: 2,
    });

    let resolveAnswer!: (value: {
      success: true;
      documentId: string;
      question: string;
      answer: string;
      sources: [];
    }) => void;

    vi.mocked(documentApi.askDocument).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAnswer = resolve;
        }),
    );

    renderAppInEnglish();

    const fileInput = screen.getByLabelText(/choose a document/i);
    const file = new File(["PDF test content"], "document.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(fileInput, {
      target: { files: [file] },
    });

    expect(
      await screen.findByText("Document indexed successfully (2 chunks)."),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "What is the main point?" },
    });

    fireEvent.click(screen.getByRole("button", { name: /ask a question/i }));

    expect(
      screen.getByRole("button", { name: "Finding an answer..." }),
    ).toBeDisabled();

    expect(
      screen.getByText(
        "The AI is searching your document and preparing a response.",
      ),
    ).toBeInTheDocument();

    expect(fileInput).toBeDisabled();

    resolveAnswer({
      success: true,
      documentId: "document-123",
      question: "What is the main point?",
      answer: "The document explains task management.",
      sources: [],
    });

    expect(
      await screen.findByText("The document explains task management."),
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "No relevant source passages were found for this question.",
      ),
    ).toBeInTheDocument();

    expect(fileInput).toBeEnabled();
  });

  it("does not submit an empty question", async () => {
    vi.mocked(documentApi.indexDocument).mockResolvedValue({
      success: true,
      documentId: "document-123",
      message: "Document indexed successfully",
      chunksCount: 2,
    });

    renderAppInEnglish();

    const file = new File(["PDF test content"], "document.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: { files: [file] },
    });

    expect(
      await screen.findByText("Document indexed successfully (2 chunks)."),
    ).toBeInTheDocument();

    const questionInput = screen.getByLabelText("Your question");
    const askButton = screen.getByRole("button", {
      name: /ask a question/i,
    });

    fireEvent.change(questionInput, {
      target: { value: "   " },
    });

    expect(askButton).toBeDisabled();
    expect(documentApi.askDocument).not.toHaveBeenCalled();
  });

  it("does not send another question while a request is pending", async () => {
    vi.mocked(documentApi.indexDocument).mockResolvedValue({
      success: true,
      documentId: "document-123",
      message: "Document indexed successfully",
      chunksCount: 2,
    });

    let resolveAnswer!: (value: {
      success: true;
      documentId: string;
      question: string;
      answer: string;
      sources: [];
    }) => void;

    vi.mocked(documentApi.askDocument).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAnswer = resolve;
        }),
    );

    renderAppInEnglish();

    const file = new File(["PDF test content"], "document.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: { files: [file] },
    });

    expect(
      await screen.findByText("Document indexed successfully (2 chunks)."),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "What is the main point?" },
    });

    const askButton = screen.getByRole("button", {
      name: /ask a question/i,
    });

    fireEvent.click(askButton);
    fireEvent.click(askButton);

    expect(documentApi.askDocument).toHaveBeenCalledTimes(1);

    resolveAnswer({
      success: true,
      documentId: "document-123",
      question: "What is the main point?",
      answer: "The document explains task management.",
      sources: [],
    });

    expect(
      await screen.findByText("The document explains task management."),
    ).toBeInTheDocument();
  });

  it("displays saved documents in the library", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    renderAppInEnglish();

    expect(await screen.findByText("company-policy.pdf")).toBeInTheDocument();

    expect(
      screen.getByText(
        new Date("2026-10-20T10:00:00.000Z").toLocaleDateString("en-US"),
      ),
    ).toBeInTheDocument();
  });

  it.each([
    ["pending", "Pending"],
    ["processing", "Processing"],
    ["failed", "Failed"],
  ] as const)(
    "shows the %s status and only allows deleting the document",
    async (status, label) => {
      vi.mocked(documentApi.listDocuments).mockResolvedValue({
        success: true,
        documents: [
          {
            id: "saved-doc-123",
            fileName: "report.pdf",
            status,
            createdAt: "2026-10-20T10:00:00.000Z",
            updatedAt: "2026-10-20T10:00:00.000Z",
          },
        ],
      });

      renderAppInEnglish();

      expect(await screen.findByText(label)).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /^report\.pdf/ }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Delete report.pdf" }),
      ).toBeEnabled();
    },
  );

  describe("summary and search", () => {
    const dates = {
      createdAt: "2026-10-20T10:00:00.000Z",
      updatedAt: "2026-10-20T10:00:00.000Z",
    };

    async function openDocument() {
      vi.mocked(documentApi.listDocuments).mockResolvedValue({
        success: true,
        documents: [
          { id: "doc-1", fileName: "first.pdf", status: "completed", ...dates },
          { id: "doc-2", fileName: "second.pdf", status: "completed", ...dates },
        ],
      });
      vi.mocked(documentApi.getDocumentHistory).mockResolvedValue({
        success: true,
        history: [],
      });

      renderAppInEnglish();
      fireEvent.click(await screen.findByText("first.pdf"));
    }

    function submitSearch(query: string) {
      const input = screen.getByLabelText("What are you looking for?");
      fireEvent.change(input, { target: { value: query } });
      fireEvent.submit(input.closest("form")!);
    }

    it("is disabled until a document is selected", async () => {
      renderAppInEnglish();
      await screen.findByText(/no saved documents yet/i);

      expect(
        screen.getByRole("button", { name: /create summary/i }),
      ).toBeDisabled();
      expect(
        screen.getByLabelText("What are you looking for?"),
      ).toBeDisabled();
    });

    it("creates a summary only when requested", async () => {
      vi.mocked(documentApi.summarizeDocument).mockResolvedValue({
        success: true,
        documentId: "doc-1",
        summary: "The main points.",
      });
      await openDocument();
      expect(documentApi.summarizeDocument).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: /create summary/i }));

      expect(
        screen.getByRole("button", { name: "Summarizing..." }),
      ).toBeDisabled();
      expect(await screen.findByText("The main points.")).toBeInTheDocument();
      expect(documentApi.summarizeDocument).toHaveBeenCalledWith("doc-1");
    });

    it("shows a specific error when the summary fails", async () => {
      vi.mocked(documentApi.summarizeDocument).mockRejectedValue(
        new documentApi.ApiError("Server error", 503, "AI_UNAVAILABLE"),
      );
      await openDocument();

      fireEvent.click(screen.getByRole("button", { name: /create summary/i }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        /temporarily unavailable/i,
      );
      expect(
        screen.getByRole("button", { name: /create summary/i }),
      ).toBeEnabled();
    });

    it("shows search results with their similarity", async () => {
      vi.mocked(documentApi.searchDocument).mockResolvedValue({
        success: true,
        query: "remote work",
        documentId: "doc-1",
        results: [{ content: "Two days a week.", score: 0.872 }],
      });
      await openDocument();

      submitSearch("  remote work  ");

      expect(await screen.findByText("Two days a week.")).toBeInTheDocument();
      expect(screen.getByText("Passage 1")).toBeInTheDocument();
      expect(screen.getByText("Similarity: 87.2%")).toBeInTheDocument();
      expect(documentApi.searchDocument).toHaveBeenCalledWith(
        "doc-1",
        "remote work",
      );
    });

    it("shows the location of each passage", async () => {
      vi.mocked(documentApi.searchDocument).mockResolvedValue({
        success: true,
        query: "work",
        documentId: "doc-1",
        results: [
          { content: "One page.", page: 3 },
          { content: "Two pages.", page: 3, lastPage: 4 },
          { content: "With heading.", heading: "מבוא" },
          { content: "Old document." },
          { content: "One row.", row: 4 },
          { content: "Sheet rows.", sheet: "עובדים", row: 2, lastRow: 14 },
        ],
      });
      await openDocument();

      submitSearch("work");
      await screen.findByText("One page.");

      const getTitles = () =>
        screen
          .getAllByRole("article")
          .map((item) => item.querySelector("strong")?.textContent);

      expect(getTitles()).toEqual([
        "Passage 1 · Page 3",
        "Passage 2 · Pages 3–4",
        "Passage 3 · Heading: מבוא",
        "Passage 4",
        "Passage 5 · Row 4",
        "Passage 6 · Sheet: עובדים · Rows 2–14",
      ]);

      fireEvent.click(screen.getByRole("button", { name: "החלפה לעברית" }));

      expect(getTitles()).toEqual([
        "קטע 1 · עמוד 3",
        "קטע 2 · עמודים 3–4",
        "קטע 3 · כותרת: מבוא",
        "קטע 4",
        "קטע 5 · שורה 4",
        "קטע 6 · גיליון: עובדים · שורות 2–14",
      ]);
    });

    it("explains when no passages match", async () => {
      vi.mocked(documentApi.searchDocument).mockResolvedValue({
        success: true,
        query: "test",
        documentId: "doc-1",
        results: [],
      });
      await openDocument();

      submitSearch("test");

      expect(
        await screen.findByText(/no matching passages were found/i),
      ).toBeInTheDocument();
    });

    it("shows an error when the search fails", async () => {
      vi.mocked(documentApi.searchDocument).mockRejectedValue(
        new Error("Failure"),
      );
      await openDocument();

      submitSearch("test");

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "The search failed.",
      );
    });

    it("does not send an empty search", async () => {
      await openDocument();

      submitSearch("   ");

      expect(documentApi.searchDocument).not.toHaveBeenCalled();
    });

    it("does not show late search results next to another document", async () => {
      let resolveSearch!: (value: documentApi.SearchDocumentResponse) => void;
      vi.mocked(documentApi.searchDocument).mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveSearch = resolve;
          }),
      );
      await openDocument();

      submitSearch("test");

      const input = screen.getByLabelText("What are you looking for?");
      expect(input).toBeEnabled();
      expect(input).toHaveAttribute("readonly");

      fireEvent.click(screen.getByText("second.pdf"));

      await act(async () => {
        resolveSearch({
          success: true,
          query: "test",
          documentId: "doc-1",
          results: [{ content: "Passage of the first document", score: 0.9 }],
        });
      });

      expect(
        screen.queryByText("Passage of the first document"),
      ).not.toBeInTheDocument();
    });

    it("does not show a late summary next to another document", async () => {
      let resolveSummary!: (value: {
        success: true;
        documentId: string;
        summary: string;
      }) => void;
      vi.mocked(documentApi.summarizeDocument).mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveSummary = resolve;
          }),
      );
      await openDocument();

      fireEvent.click(screen.getByRole("button", { name: /create summary/i }));
      fireEvent.click(screen.getByText("second.pdf"));

      await act(async () => {
        resolveSummary({
          success: true,
          documentId: "doc-1",
          summary: "Summary of the first document",
        });
      });

      expect(
        screen.queryByText("Summary of the first document"),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /create summary/i }),
      ).toBeEnabled();
    });
  });

  it("refreshes the status until processing ends", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    try {
      const savedDocument = {
        id: "saved-doc-123",
        fileName: "report.pdf",
        createdAt: "2026-10-20T10:00:00.000Z",
        updatedAt: "2026-10-20T10:00:00.000Z",
      };
      vi.mocked(documentApi.listDocuments)
        .mockResolvedValueOnce({
          success: true,
          documents: [{ ...savedDocument, status: "processing" }],
        })
        .mockResolvedValue({
          success: true,
          documents: [{ ...savedDocument, status: "completed" }],
        });

      renderAppInEnglish();
      expect(await screen.findByText("Processing")).toBeInTheDocument();

      await act(() => vi.advanceTimersByTimeAsync(3_000));

      expect(screen.queryByText("Processing")).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /^report\.pdf/ }),
      ).toBeEnabled();

      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(documentApi.listDocuments).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("closes the duplicate dialog with Escape without uploading", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved",
          fileName: "report.txt",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    renderAppInEnglish();
    await screen.findByText("report.txt");

    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: { files: [new File(["new"], "report.txt")] },
    });

    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(cancel).toHaveFocus();

    fireEvent.keyDown(cancel, { key: "Tab" });
    expect(
      screen.getByRole("button", { name: "Replace existing document" }),
    ).toHaveFocus();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(documentApi.indexDocument).not.toHaveBeenCalled();
  });

  it("does not claim the library is empty when loading fails", async () => {
    vi.mocked(documentApi.listDocuments).mockRejectedValue(
      new TypeError("Failed to fetch"),
    );

    renderAppInEnglish();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /unable to connect to the server/i,
    );
    expect(screen.queryByText(/no saved documents yet/i)).toBeNull();
  });

  it("sets the language and direction of the page", async () => {
    render(<App />);
    await screen.findByText(/עדיין אין מסמכים שמורים/);

    expect(document.documentElement).toHaveAttribute("lang", "he");
    expect(document.documentElement).toHaveAttribute("dir", "rtl");

    fireEvent.click(screen.getByRole("button", { name: "Switch to English" }));

    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(document.documentElement).toHaveAttribute("dir", "ltr");
  });

  it("replaces the usable document and not a failed copy", async () => {
    const dates = {
      createdAt: "2026-10-20T10:00:00.000Z",
      updatedAt: "2026-10-20T10:00:00.000Z",
    };
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        { id: "failed", fileName: "report.txt", status: "failed", ...dates },
        { id: "usable", fileName: "report.txt", status: "completed", ...dates },
      ],
    });
    vi.mocked(documentApi.indexDocument).mockResolvedValue({
      success: true,
      documentId: "usable",
      message: "Document indexed successfully",
      chunksCount: 1,
    });
    vi.mocked(documentApi.getDocumentHistory).mockResolvedValue({
      success: true,
      history: [],
    });

    renderAppInEnglish();
    await screen.findByText("Failed");

    const file = new File(["new"], "report.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: { files: [file] },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Replace existing document" }),
    );

    await screen.findByText("Document indexed successfully (1 chunks).");
    expect(documentApi.indexDocument).toHaveBeenCalledWith(file, "usable");
  });

  it("refreshes the document list after a failed upload", async () => {
    vi.mocked(documentApi.listDocuments)
      .mockResolvedValueOnce({ success: true, documents: [] })
      .mockResolvedValueOnce({
        success: true,
        documents: [
          {
            id: "failed-doc",
            fileName: "report.txt",
            status: "failed",
            createdAt: "2026-10-20T10:00:00.000Z",
            updatedAt: "2026-10-20T10:00:00.000Z",
          },
        ],
      });
    vi.mocked(documentApi.indexDocument).mockRejectedValue(
      new documentApi.ApiError("Server error", 503, "AI_UNAVAILABLE"),
    );

    renderAppInEnglish();
    await screen.findByText(/no saved documents yet/i);

    fireEvent.change(screen.getByLabelText(/choose a document/i), {
      target: {
        files: [new File(["text"], "report.txt", { type: "text/plain" })],
      },
    });

    expect(await screen.findByText("Failed")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /ai service is temporarily unavailable/i,
    );
  });

  describe("when replacing a document fails", () => {
    async function replaceWithError(error: Error) {
      vi.mocked(documentApi.listDocuments).mockResolvedValue({
        success: true,
        documents: [
          {
            id: "saved-doc-123",
            fileName: "report.txt",
            status: "completed",
            createdAt: "2026-10-20T10:00:00.000Z",
            updatedAt: "2026-10-20T10:00:00.000Z",
          },
        ],
      });
      vi.mocked(documentApi.getDocumentHistory).mockResolvedValue({
        success: true,
        history: [],
      });
      vi.mocked(documentApi.indexDocument).mockRejectedValue(error);

      renderAppInEnglish();
      await screen.findByText("report.txt");

      const file = new File(["new"], "report.txt", { type: "text/plain" });
      fireEvent.change(screen.getByLabelText(/choose a document/i), {
        target: { files: [file] },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Replace existing document" }),
      );

      const alert = await screen.findByRole("alert");
      expect(documentApi.indexDocument).toHaveBeenCalledWith(
        file,
        "saved-doc-123",
      );
      return alert;
    }

    it("returns to the previous version and its history", async () => {
      const alert = await replaceWithError(
        new documentApi.ApiError("Server error", 503, "AI_UNAVAILABLE"),
      );

      expect(alert).toHaveTextContent(/temporarily unavailable/i);
      expect(alert).toHaveTextContent(/previous version was kept/i);
      expect(documentApi.getDocumentHistory).toHaveBeenCalledWith(
        "saved-doc-123",
      );
      expect(screen.getByLabelText("Your question")).toBeEnabled();
    });

    it.each([
      ["the document is missing", () => new documentApi.ApiError("", 404)],
      ["the network fails", () => new TypeError("Failed to fetch")],
      ["the proxy returns 502", () => new documentApi.ApiError("", 502)],
    ])("does not claim it was kept when %s", async (_reason, createError) => {
      const alert = await replaceWithError(createError());

      expect(alert).not.toHaveTextContent(/previous version was kept/i);
      expect(screen.getByLabelText("Your question")).toBeDisabled();
    });
  });

  it("shows an empty message when a document has no question history", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    vi.mocked(documentApi.getDocumentHistory).mockResolvedValue({
      success: true,
      history: [],
    });

    renderAppInEnglish();

    fireEvent.click(await screen.findByText("company-policy.pdf"));

    fireEvent.click(screen.getByRole("button", { name: /history/i }));

    expect(
      await screen.findByText(
        "No questions have been asked about this document yet.",
      ),
    ).toBeInTheDocument();
  });

  it("shows a loading message while question history is being fetched", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    vi.mocked(documentApi.getDocumentHistory).mockReturnValue(
      new Promise(() => {}),
    );

    renderAppInEnglish();

    fireEvent.click(await screen.findByText("company-policy.pdf"));

    fireEvent.click(screen.getByRole("button", { name: /history/i }));

    expect(screen.getByText("Loading question history...")).toBeInTheDocument();
  });

  it("loads and displays question history when selecting a saved document", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    vi.mocked(documentApi.getDocumentHistory).mockResolvedValue({
      success: true,
      history: [
        {
          id: "history-123",
          question: "What is the company policy?",
          answer: "The policy describes company procedures.",
          sources: [
            {
              content: "Employees must follow company procedures.",
              score: 0.9,
            },
          ],
          createdAt: "2026-10-20T11:00:00.000Z",
        },
      ],
    });

    renderAppInEnglish();

    fireEvent.click(await screen.findByText("company-policy.pdf"));

    expect(documentApi.getDocumentHistory).toHaveBeenCalledWith(
      "saved-doc-123",
    );

    fireEvent.click(screen.getByRole("button", { name: /history/i }));

    expect(
      await screen.findByText("What is the company policy?"),
    ).toBeInTheDocument();
  });

  it("switches between history items and displays the selected answer", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    vi.mocked(documentApi.getDocumentHistory).mockResolvedValue({
      success: true,
      history: [
        {
          id: "history-1",
          question: "What is the vacation policy?",
          answer: "Employees receive 20 vacation days.",
          sources: [
            {
              content: "Vacation policy source: 20 days annually.",
              score: 0.9,
            },
          ],
          createdAt: "2026-10-20T11:00:00.000Z",
        },
        {
          id: "history-2",
          question: "What is the sick leave policy?",
          answer: "Employees receive 10 sick days.",
          sources: [
            {
              content: "Sick leave policy source: 10 days annually.",
              score: 0.8,
            },
          ],
          createdAt: "2026-10-20T12:00:00.000Z",
        },
      ],
    });

    renderAppInEnglish();

    fireEvent.click(await screen.findByText("company-policy.pdf"));
    fireEvent.click(screen.getByRole("button", { name: /history/i }));

    fireEvent.click(
      await screen.findByRole("button", {
        name: /what is the vacation policy/i,
      }),
    );

    expect(document.querySelector(".answer-text")).toHaveTextContent(
      "Employees receive 20 vacation days.",
    );

    expect(
      screen.getByText("Vacation policy source: 20 days annually."),
    ).toBeInTheDocument();

    expect(screen.getByText("Similarity: 90.0%")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: /what is the sick leave policy/i,
      }),
    );

    expect(document.querySelector(".answer-text")).toHaveTextContent(
      "Employees receive 10 sick days.",
    );

    expect(
      screen.getByText("Sick leave policy source: 10 days annually."),
    ).toBeInTheDocument();

    expect(screen.getByText("Similarity: 80.0%")).toBeInTheDocument();

    expect(
      screen.queryByText("Vacation policy source: 20 days annually."),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByText("Employees receive 20 vacation days."),
    ).not.toBeInTheDocument();
  });

  it("selects a saved document and asks a question without uploading it", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    vi.mocked(documentApi.askDocument).mockResolvedValue({
      success: true,
      documentId: "saved-doc-123",
      question: "What is the policy?",
      answer: "The policy describes company procedures.",
      sources: [],
    });

    renderAppInEnglish();

    const savedDocument = await screen.findByText("company-policy.pdf");
    fireEvent.click(savedDocument.closest("button")!);

    fireEvent.change(screen.getByLabelText("Your question"), {
      target: { value: "What is the policy?" },
    });

    fireEvent.click(screen.getByRole("button", { name: /ask a question/i }));

    expect(
      await screen.findByText("The policy describes company procedures."),
    ).toBeInTheDocument();

    expect(documentApi.askDocument).toHaveBeenCalledWith(
      "saved-doc-123",
      "What is the policy?",
    );

    expect(documentApi.indexDocument).not.toHaveBeenCalled();
  });

  it("shows an error when loading saved documents fails and allows retry", async () => {
    vi.mocked(documentApi.listDocuments)
      .mockRejectedValueOnce(new Error("Could not load saved documents"))
      .mockResolvedValueOnce({
        success: true,
        documents: [],
      });

    renderAppInEnglish();

    expect(
      await screen.findByText(/failed to load saved documents/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));

    await screen.findByText(/no saved documents/i);

    expect(documentApi.listDocuments).toHaveBeenCalledTimes(2);
  });

  it("shows an error when loading document history fails", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    vi.mocked(documentApi.getDocumentHistory).mockRejectedValue(
      new Error("Could not load history"),
    );

    renderAppInEnglish();

    fireEvent.click(await screen.findByText("company-policy.pdf"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to load the question history.",
    );

    expect(documentApi.getDocumentHistory).toHaveBeenCalledWith(
      "saved-doc-123",
    );
  });

  describe("message placement", () => {
    const uploadFile = (name: string) =>
      fireEvent.change(screen.getByLabelText(/choose a document/i), {
        target: { files: [new File(["content"], name)] },
      });

    beforeEach(() => {
      vi.mocked(documentApi.listDocuments).mockResolvedValue({
        success: true,
        documents: [
          {
            id: "saved-doc-123",
            fileName: "company-policy.pdf",
            status: "completed",
            createdAt: "2026-10-20T10:00:00.000Z",
            updatedAt: "2026-10-20T10:00:00.000Z",
          },
        ],
      });
    });

    it("shows upload messages in the upload area and clears the old one", async () => {
      vi.mocked(documentApi.indexDocument).mockResolvedValue({
        success: true,
        documentId: "document-123",
        message: "Document indexed successfully",
        chunksCount: 2,
      });

      renderAppInEnglish();
      await screen.findByText("company-policy.pdf");

      uploadFile("slides.pptx");
      expect(screen.getByRole("alert").closest(".upload-section")).not.toBeNull();

      uploadFile("notes.txt");

      const success = await screen.findByText(
        "Document indexed successfully (2 chunks).",
      );
      expect(success).toHaveAttribute("role", "status");
      expect(success).toHaveClass("success");
      expect(success.closest(".upload-section")).not.toBeNull();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("shows a question error next to the question and clears it on retry", async () => {
      vi.mocked(documentApi.askDocument)
        .mockRejectedValueOnce(new Error("Failed"))
        .mockReturnValueOnce(new Promise(() => {}));

      renderAppInEnglish();
      fireEvent.click(await screen.findByText("company-policy.pdf"));

      const question = screen.getByLabelText("Your question");
      fireEvent.change(question, { target: { value: "What is it?" } });
      fireEvent.click(screen.getByRole("button", { name: /ask a question/i }));

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent("Failed to get an answer.");
      expect(alert.closest(".panel")).toContainElement(question);
      expect(alert.closest(".upload-section")).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: /ask a question/i }));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("clears an upload error when a document is deleted", async () => {
      renderAppInEnglish();
      const deleteButton = await screen.findByRole("button", {
        name: "Delete company-policy.pdf",
      });

      uploadFile("slides.pptx");
      expect(screen.getByRole("alert")).toBeInTheDocument();

      fireEvent.click(deleteButton);

      await screen.findByText("The document was deleted.");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("translates messages that are already shown", async () => {
      renderAppInEnglish();
      fireEvent.click(await screen.findByText("company-policy.pdf"));
      expect(
        screen.getByText("Selected saved document: company-policy.pdf"),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /החלפה לעברית/ }));
      expect(
        screen.getByText("נבחר מסמך שמור: company-policy.pdf"),
      ).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole("button", { name: /switch to english/i }),
      );
      uploadFile("slides.pptx");
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Please select a PDF, DOCX, TXT, Markdown, CSV, or XLSX file.",
      );
      fireEvent.click(screen.getByRole("button", { name: /החלפה לעברית/ }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "יש לבחור קובץ PDF, DOCX, TXT, Markdown, CSV או XLSX.",
      );

      fireEvent.click(
        screen.getByRole("button", { name: "מחיקה company-policy.pdf" }),
      );
      await screen.findByText("המסמך נמחק.");

      fireEvent.click(
        screen.getByRole("button", { name: /switch to english/i }),
      );
      expect(screen.getByText("The document was deleted.")).toBeInTheDocument();
    });

    it("shows the upload result in a language selected during the upload", async () => {
      let resolveUpload!: (value: documentApi.IndexDocumentResponse) => void;
      vi.mocked(documentApi.indexDocument).mockReturnValue(
        new Promise((resolve) => {
          resolveUpload = resolve;
        }),
      );

      renderAppInEnglish();
      await screen.findByText("company-policy.pdf");
      uploadFile("notes.txt");
      fireEvent.click(screen.getByRole("button", { name: /החלפה לעברית/ }));

      await act(async () => {
        resolveUpload({
          success: true,
          documentId: "document-123",
          message: "Document indexed successfully",
          chunksCount: 2,
        });
      });

      expect(
        await screen.findByText("המסמך אונדקס בהצלחה (2 מקטעים)."),
      ).toBeInTheDocument();
    });

    it("confirms a deletion and clears the message on the next action", async () => {
      renderAppInEnglish();

      fireEvent.click(
        await screen.findByRole("button", {
          name: "Delete company-policy.pdf",
        }),
      );

      expect(
        await screen.findByText("The document was deleted."),
      ).toHaveAttribute("role", "status");

      vi.mocked(documentApi.indexDocument).mockReturnValue(
        new Promise(() => {}),
      );
      uploadFile("notes.txt");

      expect(
        screen.queryByText("The document was deleted."),
      ).not.toBeInTheDocument();
    });
  });

  it("deletes a saved document after confirmation", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    renderAppInEnglish();

    const deleteButton = await screen.findByRole("button", {
      name: "Delete company-policy.pdf",
    });

    fireEvent.click(deleteButton);

    expect(window.confirm).toHaveBeenCalled();
    expect(documentApi.deleteDocument).toHaveBeenCalledWith("saved-doc-123");

    await waitFor(() => {
      expect(screen.queryByText("company-policy.pdf")).not.toBeInTheDocument();
    });
  });

  it("does not delete a saved document when confirmation is cancelled", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    vi.mocked(window.confirm).mockReturnValue(false);

    renderAppInEnglish();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Delete company-policy.pdf",
      }),
    );

    expect(documentApi.deleteDocument).not.toHaveBeenCalled();
    expect(screen.getByText("company-policy.pdf")).toBeInTheDocument();
  });

  it("shows an error if deleting a saved document fails", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      ],
    });

    vi.mocked(documentApi.deleteDocument).mockRejectedValue(
      new Error("Failed to delete document"),
    );

    renderAppInEnglish();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Delete company-policy.pdf",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to delete the saved document.",
    );

    expect(screen.getByText("company-policy.pdf")).toBeInTheDocument();
  });

  it("renders in Hebrew by default and switches between languages", async () => {
    render(<App />);

    await screen.findByText(/עדיין אין מסמכים שמורים/i);

    expect(
      screen.getByRole("heading", { name: /ספריית המסמכים/i }),
    ).toBeInTheDocument();

    expect(document.querySelector(".app")).toHaveAttribute("lang", "he");
    expect(document.querySelector(".app")).toHaveAttribute("dir", "rtl");

    fireEvent.click(screen.getByRole("button", { name: /switch to english/i }));

    expect(
      screen.getByRole("heading", { name: /saved documents/i }),
    ).toBeInTheDocument();

    expect(document.querySelector(".app")).toHaveAttribute("lang", "en");
    expect(document.querySelector(".app")).toHaveAttribute("dir", "ltr");

    fireEvent.click(screen.getByRole("button", { name: /החלפה לעברית/i }));

    expect(
      screen.getByRole("heading", { name: /ספריית המסמכים/i }),
    ).toBeInTheDocument();
  });

  it("keeps question history separate when switching between documents", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
        {
          id: "saved-doc-456",
          fileName: "employee-guide.pdf",
          status: "completed",
          createdAt: "2026-10-21T10:00:00.000Z",
          updatedAt: "2026-10-21T10:00:00.000Z",
        },
      ],
    });

    vi.mocked(documentApi.getDocumentHistory)
      .mockResolvedValueOnce({
        success: true,
        history: [
          {
            id: "history-1",
            question: "What is the vacation policy?",
            answer: "20 vacation days.",
            sources: [],
            createdAt: "2026-10-20T11:00:00.000Z",
          },
        ],
      })
      .mockResolvedValueOnce({
        success: true,
        history: [
          {
            id: "history-2",
            question: "What is the remote work policy?",
            answer: "Employees may work remotely.",
            sources: [],
            createdAt: "2026-10-21T11:00:00.000Z",
          },
        ],
      });

    renderAppInEnglish();

    fireEvent.click(await screen.findByText("company-policy.pdf"));

    fireEvent.click(
      await screen.findByRole("button", { name: /question history/i }),
    );

    expect(
      await screen.findByText("What is the vacation policy?"),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /^employee-guide\.pdf/ }),
    );

    expect(
      await screen.findByText("What is the remote work policy?"),
    ).toBeInTheDocument();

    expect(
      screen.queryByText("What is the vacation policy?"),
    ).not.toBeInTheDocument();

    expect(documentApi.getDocumentHistory).toHaveBeenNthCalledWith(
      1,
      "saved-doc-123",
    );
    expect(documentApi.getDocumentHistory).toHaveBeenNthCalledWith(
      2,
      "saved-doc-456",
    );
  });

  it("ignores an outdated history response after switching documents", async () => {
    vi.mocked(documentApi.listDocuments).mockResolvedValue({
      success: true,
      documents: [
        {
          id: "saved-doc-123",
          fileName: "company-policy.pdf",
          status: "completed",
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
        {
          id: "saved-doc-456",
          fileName: "employee-guide.pdf",
          status: "completed",
          createdAt: "2026-10-21T10:00:00.000Z",
          updatedAt: "2026-10-21T10:00:00.000Z",
        },
      ],
    });

    let resolveFirstHistory!: (value: {
      success: true;
      history: {
        id: string;
        question: string;
        answer: string;
        sources: [];
        createdAt: string;
      }[];
    }) => void;

    vi.mocked(documentApi.getDocumentHistory)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstHistory = resolve;
          }),
      )
      .mockResolvedValueOnce({
        success: true,
        history: [
          {
            id: "history-2",
            question: "What is the remote work policy?",
            answer: "Employees may work remotely.",
            sources: [],
            createdAt: "2026-10-21T11:00:00.000Z",
          },
        ],
      });

    renderAppInEnglish();

    fireEvent.click(await screen.findByText("company-policy.pdf"));

    await waitFor(() => {
      expect(documentApi.getDocumentHistory).toHaveBeenCalledTimes(1);
    });

    const historyToggle = screen.getByRole("button", {
      name: /question history/i,
    });

    fireEvent.click(historyToggle);

    fireEvent.click(
      screen.getByRole("button", { name: /^employee-guide\.pdf/ }),
    );

    expect(
      await screen.findByText("What is the remote work policy?"),
    ).toBeInTheDocument();

    resolveFirstHistory({
      success: true,
      history: [
        {
          id: "history-1",
          question: "What is the vacation policy?",
          answer: "20 vacation days.",
          sources: [],
          createdAt: "2026-10-20T11:00:00.000Z",
        },
      ],
    });

    await waitFor(() => {
      expect(
        screen.queryByText("What is the vacation policy?"),
      ).not.toBeInTheDocument();
    });

    expect(
      screen.getByText("What is the remote work policy?"),
    ).toBeInTheDocument();
  });
});
