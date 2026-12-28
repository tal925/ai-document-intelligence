# DocuMind — AI Document Intelligence

A full-stack AI-powered document intelligence application built with TypeScript, Express, React, and Google Gemini. DocuMind extracts and indexes document content, performs semantic retrieval, and answers natural-language questions using Retrieval-Augmented Generation (RAG), with relevant source passages.

## Project Status

**Project Milestone 1.1 — In Development**

The current implementation includes document processing, semantic search, RAG-based question answering, persistent document storage, per-document question history, and automated evaluation pipelines.

The remaining development work focuses on improving retrieval and answer quality, expanding evaluation datasets, and strengthening end-to-end validation.

## Features

### Implemented

**Backend**

- Document text extraction from PDF, TXT, Markdown, and DOCX files.
- AI-powered document summarization using Google Gemini.
- Text chunking and embedding generation.
- Semantic search over indexed document content.
- Initial cross-lingual retrieval support for Hebrew and English questions and documents.
- Retrieval-Augmented Generation (RAG) for document-grounded question answering.
- Context expansion utility for evaluation experiments, with duplicate removal and document-order preservation.
- Prompt-injection mitigation by treating document content as untrusted input.
- Source-grounded answer generation with instructions to avoid unsupported claims.
- Relevant source passages and similarity scores in search and Q&A responses.
- Persistent local JSON storage for indexed documents and question history.
- Document listing, replacement, and deletion through the API.
- Per-document question history, including questions, answers, source passages, and timestamps.
- Question history retrieval with a maximum of 50 entries per document.
- File upload validation with a 5 MB upload limit.
- PDF signature validation and handling of invalid, password-protected, or text-empty PDFs.
- DOCX ZIP archive validation, including entry-count, path, encryption, and uncompressed-size limits.
- Strict UTF-8 validation and rejection of empty or unreadable text documents.
- Centralized Gemini API client configuration with a 30-second request timeout.
- Controlled handling of Gemini API errors, including quota and temporary service failures.

**Retrieval and Answer Evaluation**

- Retrieval evaluation framework measuring Recall@K, Precision@K, and Unanswerable False Positive Rate.
- Separate evaluation reporting for answerable and unanswerable questions.
- Synthetic retrieval dataset covering Hebrew and English queries, multi-chunk retrieval, and unanswerable questions.
- Deterministic retrieval tests using mocked embeddings.
- Real Gemini embedding-based retrieval evaluation with configurable Top-K and similarity thresholds.
- Answer evaluation framework measuring answer accuracy, expected-fact coverage, and abstention accuracy.
- Answer evaluation dataset covering answerable and unanswerable questions.
- Automated answer evaluation tests using mocked dependencies.
- Answer evaluation pipeline integrating semantic retrieval, context expansion, and Gemini answer generation.
- Limited real-API answer evaluation using four selected cases to control external API usage.

**Frontend**

- React and TypeScript user interface.
- Bilingual Hebrew and English interface.
- Responsive three-panel workspace layout.
- Expandable saved-document library.
- PDF, TXT, Markdown, and DOCX upload and indexing.
- Saved document selection and reuse for follow-up questions.
- Document deletion from the library.
- AI-generated answers with relevant source passages and similarity scores when available.
- Expandable per-document question history.
- Loading, success, and error states.
- Client-side file-type and file-size validation.
- Protection against duplicate question submissions.

### Planned

**Document Processing and Application Capabilities**

- Dedicated frontend workflows for document summarization and semantic search.
- CSV and XLSX document support.
- Database-backed document storage.
- OCR for scanned documents.
- Improved document structure preservation, including headings and source locations.
- More comprehensive input and extracted-text limits.
- Rate limiting and additional API protection.
- Clear document-retention and deletion policies.
- More extensive automated end-to-end testing.

**Advanced Question Understanding and Answer Quality**

- Improved cross-lingual question answering and broader evaluation.
- Understanding paraphrased and indirect questions.
- Context-aware identification of people, organizations, roles, dates, and numbers.
- Multi-passage reasoning across document sections and pages.
- Context-aware follow-up questions.
- Improved retrieval of exact facts and specific details.
- Hybrid retrieval combining semantic and keyword search.
- Evaluation of reranking and entity-aware retrieval techniques.
- Improved context selection and evidence coverage.
- Detection and transparent handling of contradictory document information.
- More reliable abstention when sufficient supporting evidence is unavailable.

**AI Quality Evaluation**

- Larger and more representative evaluation datasets.
- Retrieval ranking metrics such as MRR and nDCG where applicable.
- Answer faithfulness and factual accuracy evaluation.
- Source relevance and citation correctness evaluation.
- Evaluation of contradictory and partially supported information.
- Regression testing across previously supported scenarios.
- Performance and external API usage measurements.
- Evaluation results and known limitations documented by version.

## Future Development — User Accounts and Access Management (Version 2.0)

Multi-user functionality is planned only after Version 1.1 requirements have been implemented, tested, and validated.

Planned capabilities:

- User registration and login.
- Secure logout and session management.
- Personal document libraries.
- Document ownership and user-specific question history.
- Server-side authentication and authorization.
- Data isolation between users.
- Secure password hashing and storage.
- Database-backed user and document management.
- Automated authentication, authorization, and data-isolation tests.

## Technology Stack

- **Runtime:** Node.js 24+
- **Language:** TypeScript
- **Backend:** Express
- **Frontend:** React, Vite
- **AI:** Google Gemini API and embedding models
- **Document processing:** `pdf-parse`, `mammoth`, `yauzl`
- **Uploads:** Multer
- **Testing:** Vitest, Supertest, React Testing Library, JSZip

## Architecture

### Project Structure

```text
ai-learning-project/
├── client/                  # React and Vite frontend
├── server/                  # Express backend
│   └── src/
│       ├── scripts/         # Retrieval and answer evaluation
│       ├── services/        # Document, AI, and retrieval services
│       ├── app.ts           # API application
│       ├── app.test.ts      # API tests
│       ├── index.ts
│       └── server.ts        # Server entry point
├── data/                    # Local document storage (runtime)
├── docs/                    # Project documentation
├── package.json
├── package-lock.json
└── README.md
```

### Application Workflow

1. **Upload:** The frontend sends a supported document to the backend.
2. **Validation and extraction:** The backend validates the file and extracts its text using the appropriate parser.
3. **Chunking and embeddings:** Extracted text is divided into overlapping chunks and converted into embeddings.
4. **Storage:** Indexed chunks, embeddings, document metadata, and question history are persisted in local JSON storage.
5. **Retrieval:** A user's question is compared semantically with the indexed document chunks.
6. **Context selection:** The most relevant retrieved chunks are selected as the context for answer generation, without automatically adding adjacent chunks.
7. **Answer generation:** The retrieved context is sent to Gemini to generate a document-grounded answer.
8. **Sources:** The API returns the answer with relevant source passages and similarity scores.
9. **History:** Questions, answers, sources, and timestamps are saved per document.
10. **Deletion:** Deleting a document removes its associated data from the local document store.
11. **Evaluation:** Separate retrieval and answer evaluation pipelines measure retrieval quality and generated answer quality.

## API Endpoints

| Method | Endpoint                             | Description                                      |
| ------ | ------------------------------------ | ------------------------------------------------ |
| GET    | `/api/health`                        | Check server status                              |
| GET    | `/api/documents`                     | List indexed documents                           |
| GET    | `/api/documents/:documentId/history` | Retrieve document question history               |
| POST   | `/api/documents/summary`             | Summarize submitted text                         |
| POST   | `/api/documents/upload`              | Upload a supported document and return a summary |
| POST   | `/api/documents/index`               | Extract, chunk, embed, and persist a document    |
| POST   | `/api/documents/search`              | Search a new or indexed document                 |
| POST   | `/api/documents/ask`                 | Answer a question using RAG                      |
| DELETE | `/api/documents/:documentId`         | Delete an indexed document and its history       |

### API Notes

- Upload and indexing endpoints accept multipart form data using a `file` field.
- The search endpoint accepts a query and either a file or an existing `documentId`.
- The ask endpoint accepts JSON containing `documentId` and `question`.
- The maximum uploaded file size is 5 MB.
- Supported formats are PDF, TXT, Markdown, and DOCX.
- Question history is stored per document and persists across application restarts.
- Each document retains up to 50 question-and-answer entries.
- Replacing a document preserves its existing question history.
- Deleting a document also deletes its associated history.

## Getting Started

### Prerequisites

- Node.js 24 or later
- npm
- A Google Gemini API key

### 1. Install Dependencies

From the repository root:

```bash
npm install
npm --prefix client install
```

### 2. Configure Environment Variables

Create a `.env` file in the repository root:

```env
GEMINI_API_KEY=your_gemini_api_key
```

Do not commit `.env` or expose your API key.

The document store can optionally be configured using:

```env
DOCUMENT_STORE_PATH=./data/documents.json
```

### 3. Start the Backend

From the repository root:

```bash
npm run dev
```

The backend runs on port `3000`.

Check server status:

`http://localhost:3000/api/health`

### 4. Start the Frontend

Open a second terminal from the repository root:

```bash
npm --prefix client run dev
```

Open the local URL printed by Vite.

## Testing and Validation

The project includes automated backend and frontend tests.

### Backend Tests

```bash
npm test
```

### Frontend Tests

```bash
npm --prefix client test
```

### End-to-End Tests

Runs the app in a browser with simulated AI services, so no API key is needed:

```bash
npm run test:e2e
```

> **Windows:** open the terminal with an uppercase drive letter (`C:\...`, not `c:\...`). With a lowercase drive letter, the tests fail to run.

### TypeScript and Build Validation

```bash
npm run typecheck:server
npm --prefix client run build
```

### Latest Recorded Automated Test Results

- **Backend:** 181 tests passed.
- **Frontend:** 33 tests passed.
- **Total:** 214 tests passed across 16 test files.

All tests passed in the latest validation run, with no failed tests.

### Manual Validation

The following scenarios have been manually tested:

- PDF and DOCX document uploads.
- Document indexing and display in the saved-document library.
- Document deletion.
- Hebrew and English question answering.
- Cross-lingual retrieval: Tested Hebrew queries against English documents and vice versa. Basic functionality is implemented, but retrieval results are not yet consistently accurate.
- Question history persistence after browser refresh.
- Retrieval of previous answers and source passages.
- Question-history isolation between documents.
- Preservation of history when replacing a document.
- Removal of history when deleting a document.

Manual testing does not replace automated end-to-end tests.

## Evaluation

### Retrieval Evaluation

Run:

```bash
npm run evaluate:retrieval
```

The retrieval evaluation pipeline measures:

- Recall@K
- Precision@K
- Unanswerable False Positive Rate

It supports configurable Top-K values and reports retrieved chunk indexes and similarity scores.

The current synthetic dataset is intended for controlled evaluation and should not be treated as a representative benchmark of general retrieval quality.

#### Latest Recorded Retrieval Evaluation Results

The retrieval evaluation was executed using real Gemini embeddings.

- **Evaluation dataset:** 10 document chunks and 23 evaluation cases.
- **Top-K:** 10.
- **Similarity thresholds tested:** 0.62, 0.65, 0.70, 0.75, 0.80, and 0.85.
- **Production retrieval threshold:** 0.62.

| Threshold | Answerable Recall | Answerable Precision | Unanswerable FPR |
| --------- | ----------------: | -------------------: | ---------------: |
| 0.62      |           100.00% |               34.71% |          100.00% |
| 0.65      |           100.00% |               52.50% |           66.67% |
| 0.70      |           100.00% |               89.17% |           66.67% |
| 0.75      |            82.50% |               85.00% |           33.33% |
| 0.80      |            65.00% |               65.00% |            0.00% |
| 0.85      |            45.00% |               45.00% |            0.00% |

The results demonstrate a trade-off between retrieving relevant information and rejecting unsupported questions. At a threshold of 0.70, the evaluation achieved 100% answerable recall and 89.17% precision, while the unanswerable false positive rate remained 66.67%.

A higher threshold reduced false positives but also reduced the retrieval of relevant chunks. Based on the current limited dataset, the production threshold remains 0.62 rather than changing it based on a small evaluation sample.

These results are based on a small synthetic dataset and do not represent a general benchmark of retrieval quality.

#### Context Expansion Evaluation

Context expansion was also evaluated separately to measure whether adding neighboring chunks improves the retrieved context.

The comparison showed that context expansion reduced precision at every tested threshold, while recall remained unchanged at most thresholds.

At a threshold of 0.70:

| Metric               | Direct Retrieval | Expanded Context |
| -------------------- | ---------------: | ---------------: |
| Answerable Recall    |          100.00% |          100.00% |
| Answerable Precision |           89.17% |           35.88% |
| Unanswerable FPR     |           66.67% |           66.67% |

Focused case analysis also showed that automatically adding neighboring chunks could introduce unrelated content.

For this reason, the production Q&A workflow uses the directly retrieved chunks without automatic context expansion. The context expansion utility remains available for evaluation experiments.

These findings are specific to the current evaluation dataset and require validation with larger and more representative datasets.

### Answer Evaluation

Run:

```bash
npm run evaluate:answers
```

The current real-API evaluation runs four selected cases from the answer evaluation dataset.

It uses Google Gemini embeddings and answer generation to measure:

- Answer accuracy
- Expected-fact coverage
- Abstention accuracy

A valid `GEMINI_API_KEY` is required. This evaluation makes external API calls and may consume API quota.

The selected cases are configured in `server/src/scripts/evaluateAnswers.ts`.

#### Latest Recorded Answer Evaluation Results

The real-API answer evaluation was executed using four selected cases.

| Metric              |  Result |
| ------------------- | ------: |
| Total cases         |       4 |
| Correct answers     |       4 |
| Incorrect answers   |       0 |
| Answer accuracy     | 100.00% |
| Fact coverage       | 100.00% |
| Abstention accuracy | 100.00% |

All four selected cases passed, including two unanswerable questions where the system correctly abstained from answering.

These results demonstrate successful performance on the selected evaluation cases but should not be interpreted as a general measure of answer quality. A larger and more representative dataset is required for broader validation.

### Advanced Question Answering Evaluation — Planned

Future evaluation will cover:

- Cross-lingual questions.
- Paraphrased and indirect questions.
- Entity-based and exact-information questions.
- Multi-passage reasoning.
- Context-dependent follow-up questions.
- Contradictory and partially supported information.
- Unanswerable questions.

Additional evaluation will measure retrieval relevance, answer faithfulness, source correctness, abstention accuracy, latency, and external API usage.

Changes to chunking, embeddings, retrieval, reranking, or prompts will be evaluated against a consistent dataset to identify regressions.

## Storage, Security, and Limitations

- Indexed documents, including their chunks and embeddings, are persisted in `data/documents.json` by default.
- `DOCUMENT_STORE_PATH` can be used to configure a different storage-file path.
- Local JSON storage is intended for the current single-user project scope, not as a production database.
- Uploaded files are processed in memory rather than stored as separate uploaded files.
- File uploads are limited to 5 MB.
- Supported file types are validated by file extension and MIME type.
- PDF files are validated by their file signature and rejected if they are invalid, password-protected, or contain no extractable text.
- TXT and MD files are decoded using strict UTF-8 validation.
- DOCX files undergo ZIP archive validation before text extraction, including limits on the number of entries, individual and total decompressed sizes, path validation, and encryption checks.
- Empty or invalid documents are rejected.
- Authentication and user-level access control are not currently implemented.
- Scanned PDFs requiring OCR are not currently supported.
- DOCX extraction focuses on text and does not preserve the complete original document formatting.
- The frontend does not yet expose every backend capability; summarization and semantic search are available through the API.
- Retrieval quality depends on document content, chunking, embeddings, and similarity thresholds.
- Current retrieval evaluation uses a limited synthetic dataset of 10 chunks and 23 cases; it does not represent all real-world document types and question patterns.
- The current threshold evaluation shows a trade-off between retrieval recall, precision, and rejection of unanswerable questions. The production threshold has not yet been changed based on these limited results.
- Context expansion can introduce unrelated neighboring chunks and reduce retrieval precision. It is therefore not used automatically in the production Q&A workflow.
- Real-API answer evaluation currently covers only four selected cases.
- Answer evaluation uses expected-fact matching and does not fully measure semantic correctness or answer faithfulness.
- Advanced paraphrase understanding, indirect questions, multi-passage reasoning, and contextual follow-ups require further implementation and evaluation.
- Rate limiting is not currently implemented because the application is intended for local development. It should be implemented before public deployment to protect AI-consuming endpoints from excessive requests and unexpected API costs.
- Automatic backups and a documented retention policy remain areas for further hardening.

## Project Roadmap

**Version 1.1 — Current Development**

Complete the existing single-user document intelligence workflow, strengthen validation and security, expand automated end-to-end testing, and improve answer quality using representative evaluation datasets.

**Version 2.0 — Planned**

Introduce user accounts, authentication, authorization, document ownership, and user-specific data isolation after Version 1.1 acceptance criteria have been validated.

## License

This project is licensed under the ISC License. See the [LICENSE](LICENSE) file for the full license text.

## Project Documentation

The `docs/` directory contains the Hebrew system specification, documenting requirements, architecture, API design, security considerations, testing strategy, and the development roadmap.
