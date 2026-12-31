const API_BASE_URL = "";

export interface IndexDocumentResponse {
  success: boolean;
  documentId: string;
  message: string;
  chunksCount: number;
}

export interface DocumentSource {
  content?: string;
  text?: string;
  score?: number;
  similarity?: number;
  page?: number;
  lastPage?: number;
  heading?: string;
  sheet?: string;
  row?: number;
  lastRow?: number;
  [key: string]: unknown;
}

export interface AskDocumentResponse {
  success: boolean;
  documentId: string;
  question: string;
  answer: string;
  sources: DocumentSource[];
  isSummary?: boolean;
}

export interface QuestionHistoryItem {
  id: string;
  question: string;
  answer: string;
  sources: DocumentSource[];
  isSummary?: boolean;
  createdAt: string;
}

export interface DocumentHistoryResponse {
  success: boolean;
  history: QuestionHistoryItem[];
}

interface ApiErrorResponse {
  success: false;
  code?: string;
  error: string;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function readError(
  response: Response,
): Promise<{ message: string; code?: string }> {
  const data = (await response
    .json()
    .catch(() => null)) as Partial<ApiErrorResponse> | null;

  if (typeof data?.error === "string" && data.error.trim()) {
    return {
      message: data.error,
      code: data.code,
    };
  }

  return {
    message: "An unexpected error occurred. Please try again later.",
  };
}

export async function indexDocument(
  file: File,
  replaceDocumentId?: string,
): Promise<IndexDocumentResponse> {
  const formData = new FormData();
  formData.append("file", file);

  if (replaceDocumentId) {
    formData.append("replaceDocumentId", replaceDocumentId);
  }

  const response = await fetch(`${API_BASE_URL}/api/documents/index`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const error = await readError(response);
    throw new ApiError(error.message, response.status, error.code);
  }

  return (await response.json()) as IndexDocumentResponse;
}

export type DocumentStatus = "pending" | "processing" | "completed" | "failed";

export interface DocumentSummary {
  id: string;
  fileName: string;
  status: DocumentStatus;
  createdAt: string;
  updatedAt: string;
}

export async function listDocuments(): Promise<ListDocumentsResponse> {
  const response = await fetch(`${API_BASE_URL}/api/documents`);

  if (!response.ok) {
    const error = await readError(response);
    throw new ApiError(error.message, response.status, error.code);
  }

  return (await response.json()) as ListDocumentsResponse;
}

export interface ListDocumentsResponse {
  success: boolean;
  documents: DocumentSummary[];
}

export async function deleteDocument(documentId: string): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/api/documents/${encodeURIComponent(documentId)}`,
    {
      method: "DELETE",
    },
  );

  if (!response.ok) {
    const error = await readError(response);
    throw new ApiError(error.message, response.status, error.code);
  }
}

export async function askDocument(
  documentId: string,
  question: string,
): Promise<AskDocumentResponse> {
  const response = await fetch(`${API_BASE_URL}/api/documents/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ documentId, question }),
  });

  if (!response.ok) {
    const error = await readError(response);
    throw new ApiError(error.message, response.status, error.code);
  }

  return (await response.json()) as AskDocumentResponse;
}

export interface SummarizeDocumentResponse {
  success: boolean;
  documentId: string;
  summary: string;
}

export async function summarizeDocument(
  documentId: string,
): Promise<SummarizeDocumentResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/documents/${encodeURIComponent(documentId)}/summary`,
    {
      method: "POST",
    },
  );

  if (!response.ok) {
    const error = await readError(response);
    throw new ApiError(error.message, response.status, error.code);
  }

  return (await response.json()) as SummarizeDocumentResponse;
}

export interface SearchDocumentResponse {
  success: boolean;
  query: string;
  documentId: string;
  results: DocumentSource[];
}

export async function searchDocument(
  documentId: string,
  query: string,
): Promise<SearchDocumentResponse> {
  const response = await fetch(`${API_BASE_URL}/api/documents/search`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ documentId, query }),
  });

  if (!response.ok) {
    const error = await readError(response);
    throw new ApiError(error.message, response.status, error.code);
  }

  return (await response.json()) as SearchDocumentResponse;
}

export async function getDocumentHistory(
  documentId: string,
): Promise<DocumentHistoryResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/documents/${encodeURIComponent(documentId)}/history`,
  );

  if (!response.ok) {
    const error = await readError(response);
    throw new ApiError(error.message, response.status, error.code);
  }

  return (await response.json()) as DocumentHistoryResponse;
}
