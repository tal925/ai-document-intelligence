# DocuMind — AI Document Intelligence

A full-stack document intelligence application built with TypeScript, Express, React, and Google Gemini. DocuMind extracts text from supported documents, generates AI summaries through its API, performs semantic search, and answers questions grounded in relevant document passages using Retrieval-Augmented Generation (RAG).

## Features

### Implemented

**Backend**

- PDF, TXT, Markdown, and DOCX text extraction.
- AI-powered document summarization using Google Gemini.
- Text chunking and embedding generation.
- Semantic search over document content.
- Cross-lingual semantic retrieval, tested with Hebrew questions over English documents and English questions over Hebrew documents.
- Retrieval-Augmented Generation (RAG) for document-grounded question answering.
- Context expansion for RAG: includes adjacent document chunks around semantically retrieved passages, removes duplicates, and preserves document order before answer generation.
- Prompt-injection mitigation through instructions that treat document content as untrusted data rather than executable instructions.
- Source-grounded answer generation with instructions to include relevant facts and process steps while avoiding unsupported claims.
- Relevant source passages and similarity scores in search and Q&A responses.
- Persistent local JSON storage for indexed documents.
- Document listing and deletion through the API.
- Upload size limit of 5 MB and input validation.
- Validation of uploaded file content, including invalid PDF signatures, malformed or password-protected PDFs, malformed DOCX files, DOCX ZIP archive entry-count and uncompressed-size limits, invalid UTF-8 text, and empty documents.
- API error handling and automated tests.
- Retrieval evaluation framework with Recall@K, Precision@K, and Unanswerable False Positive Rate metrics.
- Separate evaluation reporting for answerable and unanswerable queries, including per-case results and aggregate metrics.
- Automated retrieval pipeline tests using a synthetic dataset covering English and Hebrew queries, multi-chunk retrieval, and questions with no relevant answer.
- Deterministic retrieval evaluation tests using mocked embeddings to validate retrieval behavior and metric calculations without external AI API calls.
- Real embedding-based retrieval evaluation using Google Gemini, with configurable Top-K and per-query retrieved chunk indexes and similarity scores.
- Answer evaluation framework measuring answer accuracy, expected-fact coverage, and abstention accuracy.
- Answer evaluation dataset covering answerable and unanswerable questions.
- Automated answer evaluation tests validating correct answers, missing facts, and appropriate abstention.
- Answer evaluation pipeline integrating semantic retrieval, context expansion, and Gemini answer generation.
- Limited real-API answer evaluation configured to run four selected cases to control external API usage.
- Persistent per-document question history, including questions, answers, source passages, and timestamps.
- Question history retrieval through a dedicated API endpoint, with a maximum of 50 entries per document.

**Frontend**

- React and TypeScript user interface.
- Bilingual interface with Hebrew and English language support.
- Responsive three-panel workspace layout, adapting to desktop, tablet, and mobile screens.
- Expandable saved document library to keep the workspace compact.
- PDF, TXT, Markdown, and DOCX upload and indexing.
- Saved document library with document selection and reuse for follow-up questions.
- Ability to delete saved documents from the library.
- Question submission for indexed documents.
- AI-generated answers and source display, including similarity scores when available.
- Loading, success, and error states.
- Client-side file-type and file-size validation.
- Protection against duplicate question submissions.
- Expandable per-document question history, allowing users to revisit previous questions, answers, and sources.

### Planned

- A dedicated UI for document summarization and semantic search.
- Spreadsheet file support.
- Database-backed document storage.
- Larger and more representative retrieval and answer evaluation datasets.
- More extensive end-to-end testing.
- OCR support for scanned documents.
- User accounts and access permissions.

## Technology Stack

- **Runtime:** Node.js 24+
- **Language:** TypeScript
- **Backend:** Express
- **Frontend:** React, Vite
- **AI:** Google Gemini API and embedding models
- **Document processing:** `pdf-parse`, `mammoth`, `yauzl`, custom text extraction and chunking
- **Uploads:** Multer
- **Testing:** Vitest, Supertest, React Testing Library, JSZip

## Architecture

### Project Structure

```text
ai-learning-project/
├── client/                  # Frontend – React and Vite
├── server/                  # Backend – Node.js and Express
│   └── src/
│       ├── scripts/         # Evaluation scripts
│       ├── services/        # Backend services
│       ├── app.ts
│       ├── app.test.ts
│       ├── index.ts
│       └── server.ts
├── data/                    # Local document storage
├── docs/                    # Project documentation
├── .env                     # Environment variables
├── package.json
├── package-lock.json
└── README.md
```

### Application Workflow

1. **Upload:** The frontend accepts PDF, TXT, Markdown, and DOCX files and sends them to the backend for indexing.
2. **Extraction:** The backend extracts text from the supported document format.
3. **Chunking and embeddings:** Text is split into chunks, and embeddings are generated.
4. **Storage:** Indexed chunks, embeddings, and per-document question history are saved in a local JSON file. Document metadata is exposed through the document-list API for the frontend library.
5. **Retrieval:** A user question is compared with stored document chunks using semantic search.
6. **Context expansion and answer generation:** Adjacent chunks are added around retrieved passages, with duplicates removed and document order preserved. The expanded context is sent to Gemini to generate a grounded answer. Prompt instructions emphasize completeness while preventing unsupported claims.
7. **Sources:** The API returns the answer alongside relevant source passages and similarity scores.
8. **Evaluation:** Separate retrieval and answer evaluation pipelines measure retrieval quality and generated answer quality. Retrieval metrics include Recall@K, Precision@K, and the false-positive rate for unanswerable queries. Answer metrics include answer accuracy, expected-fact coverage, and abstention accuracy. Automated tests validate retrieval behavior, evaluation metrics, and answer evaluation logic. Real-API evaluation uses Google Gemini embeddings and answer generation. The answer evaluation script currently runs four selected cases from the larger dataset.
9. **Deletion:** Users can delete saved documents through the frontend. The backend removes the corresponding document from persistent storage.
10. **Question history:** Successful questions and generated answers are saved per document, together with their source passages and timestamps. Users can retrieve and revisit previous conversations through the frontend.

## API Endpoints

| Method | Endpoint                             | Description                                            |
| ------ | ------------------------------------ | ------------------------------------------------------ |
| GET    | `/api/health`                        | Check server status                                    |
| GET    | `/api/documents`                     | List previously indexed documents                      |
| GET    | `/api/documents/:documentId/history` | Retrieve the question history of an indexed document   |
| POST   | `/api/documents/summary`             | Summarize submitted text                               |
| POST   | `/api/documents/upload`              | Upload a supported document and return a summary       |
| POST   | `/api/documents/index`               | Extract, chunk, embed, and persist a document          |
| POST   | `/api/documents/search`              | Search a newly uploaded or previously indexed document |
| POST   | `/api/documents/ask`                 | Answer a question about an indexed document using RAG  |
| DELETE | `/api/documents/:documentId`         | Delete an indexed document from persistent storage     |

### API Notes

- Document upload and indexing endpoints accept multipart form data with a `file` field.
- The search endpoint accepts a `query` and either a file or an existing `documentId`.
- The ask endpoint accepts JSON containing `documentId` and `question`.
- The maximum upload size is 5 MB.
- Both the frontend and backend API support PDF, TXT, Markdown, and DOCX files, subject to the upload size limit.
- Deleting a document removes its saved content from the local document store.
- Question history is stored per document and persists across application restarts.
- Each document retains up to 50 question-and-answer entries, including their sources and timestamps.
- Replacing a document preserves its existing question history; deleting a document also deletes its history.

## Getting Started

### Prerequisites

- Node.js 24 or later
- npm
- A Google Gemini API key

### 1. Install dependencies

From the repository root:

```bash
npm install
npm --prefix client install
```

### 2. Configure environment variables

Ensure a `.env` file exists in the repository root and contains your `GEMINI_API_KEY`.

Do not commit `.env` or expose your API key.

### 3. Start the backend

From the repository root:

```bash
npx tsx server/src/server.ts
```

The backend runs on port `3000`.

Check its status at:

`http://localhost:3000/api/health`

### 4. Start the frontend

Open a second terminal from the repository root:

```bash
npm --prefix client run dev
```

Open the local URL printed by Vite in the terminal.

## Testing and Validation

The project includes automated backend and frontend tests.

### Backend tests

Run from the repository root:

```bash
npm test
```

### Frontend tests

Run from the repository root:

```bash
npm --prefix client test
```

### TypeScript validation

```bash
npm run typecheck:server
npm --prefix client run build
```

### Current test results

The latest verified test run includes:

- **Backend:** 163 tests passed.
- **Frontend:** 28 tests passed.
- **Total:** 191 tests passed across 16 test files.

These results represent the latest recorded test run and may change as the project evolves.

### Manual End-to-End Testing

Manual testing was performed through the running application.

Verified scenarios:

- Uploaded PDF and DOCX documents successfully.
- Confirmed uploaded documents appear in the document library.
- Verified document count updates correctly.
- Deleted documents successfully.
- Tested document question answering in Hebrew and English.
- Verified cross-lingual retrieval in both directions:
  - Hebrew questions on Hebrew documents.
  - English questions on Hebrew documents.
  - Hebrew questions on English PDF documents.
  - English questions on English PDF documents.
- Verified that question history persists after refreshing the browser.
- Retrieved previous answers and their source passages from the document history.
- Verified that question history is isolated per document.
- Confirmed that replacing a document preserves its history and deleting a document removes it.
- Verified that the history displays the latest questions first and retains up to 50 entries per document.

Some question phrasings may return an insufficient-information response, while more specific wording can retrieve the relevant information.

## Evaluation

### Retrieval evaluation

Run:

```bash
npm run evaluate:retrieval
```

The retrieval evaluation pipeline measures retrieval quality using Recall@K, Precision@K, and Unanswerable False Positive Rate. It supports configurable Top-K values and reports retrieved chunk indexes and similarity scores.

### Answer evaluation

Run:

```bash
npm run evaluate:answers
```

This command runs a limited answer evaluation using four selected cases from the evaluation dataset. It uses real Google Gemini embeddings and answer generation to measure answer accuracy, expected-fact coverage, and abstention accuracy.

The evaluation requires a valid `GEMINI_API_KEY` and makes external API calls. The selected cases are configured in `server/src/scripts/evaluateAnswers.ts`.

## Storage and Limitations

- Indexed documents are persisted in `data/documents.json` by default.
- Set `DOCUMENT_STORE_PATH` to use a different storage-file path.
- Local JSON storage is intended for the current project scope and is not a substitute for a production database.
- Both the frontend and backend support PDF, TXT, Markdown, and DOCX uploads, subject to the 5 MB upload limit.
- Document-grounded answers depend on retrieval quality and the content available in the indexed document.
- Scanned PDFs requiring OCR are not currently supported.
- The frontend does not yet expose every backend capability; summarization and semantic search are available through the API.
- Retrieval evaluation currently uses a small synthetic dataset and should not be interpreted as a general benchmark of retrieval performance.
- Answer evaluation currently runs only four selected cases against the real Gemini API; results from this limited run should not be interpreted as a general measure of answer quality.

## Project Status

This repository contains a working full-stack prototype with document indexing, semantic retrieval, grounded question answering, persistent per-document question history, document management, and retrieval and answer evaluation pipelines.

The project currently includes 191 passing automated tests across backend and frontend components. Features listed under **Planned** are not represented as implemented functionality.

## License

No open-source license has been selected for this project yet.

## Project Documentation

The `docs/` directory contains the Hebrew system specification, documenting the project's requirements, architecture, API design, security considerations, testing strategy, and development roadmap.
