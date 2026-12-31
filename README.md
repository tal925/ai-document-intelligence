# DocuMind

[![Tests](https://github.com/tal925/ai-document-intelligence/actions/workflows/tests.yml/badge.svg)](https://github.com/tal925/ai-document-intelligence/actions/workflows/tests.yml)

**Ask your documents questions, and see exactly where each answer comes from.**

DocuMind is a full-stack web app for working with documents. Upload a file, get a short summary, search it by meaning, and ask questions in Hebrew or English. Answers are based only on the document and are shown with the passages they came from.

Built with TypeScript, React, Express, and Google Gemini.

![DocuMind showing an answer, its source, and a summary of a sample service agreement](docs/screenshot.png)

## What You Can Do

- **Upload** PDF, Word, Excel, CSV, Markdown, and text files.
- **Summarize** a document in two clear points, with a button or by asking "What is this document about?".
- **Search by meaning**, not only by exact words.
- **Ask questions** in Hebrew or English. Answers and summaries are written in Hebrew.
- **Check the source** of each answer: the page, the heading, or the sheet and row.
- **Return to earlier questions** in the history of each document.
- **Work in Hebrew or English**, with a fully bilingual interface.

If the document does not contain the answer, DocuMind is instructed to say so instead of guessing.

### Example

From a fictional resume in the project's test data:

| Question                | Answer                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------- |
| Whose resume is this?   | זהו קורות החיים של נועה כהן.                                                        |
| כמה שפות המועמדת יודעת? | המועמדת יודעת שלוש שפות: עברית (שפת אם), אנגלית (רמה גבוהה) וצרפתית (רמה בסיסית). |

Neither answer is written as a sentence in the document. The name appears only at the top, and the languages appear only as a list.

## How I Built It

I built DocuMind step by step between October and December 2026, starting from a small server and testing each part before adding the next.

1. **Foundation:** an Express server, a first connection to Gemini, and automated tests.
2. **Questions about documents:** PDF reading, splitting text into chunks, and search by meaning.
3. **User interface:** a React app with a document library, in Hebrew and English.
4. **Measuring quality:** sample questions with known answers, to check changes with numbers.
5. **Reliability:** file validation, clear errors, usage limits, and browser tests.
6. **More formats:** Word, CSV, and Excel files, with the location of each source.

### Problems I Solved

| Problem | What I found | Solution |
| --- | --- | --- |
| "Whose resume is this?" got no answer | The similarity score was just below the fixed threshold | Choose chunks by their distance from the best match |
| Some answers came back in English | The language instruction was not always followed | Repeat it after the question, and check the language in the evaluation |
| Saving sometimes failed on Windows | The storage file was locked for a moment | Retry a few times before reporting an error |
| A tiny Excel file could crash the server | It could use far more memory than its size suggests | Read Excel files separately, with memory and time limits |

### Working with AI Tools

I used Claude Code as a development assistant for planning, writing code, and reviewing changes. I approved each step, and changes were checked with automated tests.

## Getting Started

You need [Node.js](https://nodejs.org/) 24 or later and a [Google Gemini API key](https://aistudio.google.com/apikey).

**1. Install the dependencies**

```bash
npm install
npm --prefix client install
```

**2. Add your API key**

Create a file named `.env` in the project folder:

```env
GEMINI_API_KEY=your_gemini_api_key
```

Keep this file private. It is already excluded from Git.

**3. Start the server**

```bash
npm run dev
```

**4. Start the app in a second terminal**

```bash
npm --prefix client run dev
```

Open the address that Vite prints, usually `http://localhost:5173`.

## How It Works

```mermaid
flowchart LR
  A[Upload] --> B[Extract text]
  B --> C[Split into chunks]
  C --> D[Create embeddings]
  D --> E[(Local JSON file)]
  Q[Question] --> F[Find closest chunks]
  E --> F
  F --> G[Gemini writes an answer]
  G --> H[Answer and sources]
```

1. The server checks the file and extracts its text, including page, heading, or row locations.
2. The text is split into overlapping chunks, and each chunk gets an embedding: a list of numbers that represents its meaning.
3. A question is compared with every chunk. The best match is always used, with up to two more chunks that score within 0.1 of it.
4. Gemini receives only those chunks and writes an answer based on them.

A general request, such as "Summarize this document", skips the search and uses the whole document instead.

## Technology

| Area               | Tools                                                              |
| ------------------ | ------------------------------------------------------------------ |
| Frontend           | React, TypeScript, Vite                                            |
| Backend            | Node.js, Express, TypeScript                                       |
| AI                 | Google Gemini for text and embeddings                              |
| Document reading   | `pdf-parse`, `mammoth`, `csv-parse`, `read-excel-file`, `yauzl`    |
| Testing            | Vitest, React Testing Library, Supertest, Playwright               |

```text
client/        React app
server/src/    Express API, document services, and evaluation scripts
e2e/           Browser tests
docs/          System specification (Hebrew), first prompt experiments, and screenshot
data/          Saved documents, created when the server runs
```

## Quality

### Automated Tests

| Tests   | Passed | Command                    |
| ------- | -----: | -------------------------- |
| Server  |    374 | `npm test`                 |
| Client  |     79 | `npm --prefix client test` |
| Browser |      6 | `npm run test:e2e`         |

All of these use simulated AI services, so they need no API key. Before the first browser test, run `npx playwright install chromium`.

To check types, code style, and the production build:

```bash
npm run typecheck:server
npm --prefix client run lint
npm --prefix client run build
```

> **Windows:** open the terminal with an uppercase drive letter (`C:\`, not `c:\`). Otherwise the tests fail to start.

### Answer Quality

```bash
npm run evaluate:answers
```

This asks Gemini 14 questions about four sample documents. They include questions in one language about a document in the other, questions with no answer in the document, and a document that tries to give the AI malicious instructions.

**Latest result: 14 of 14 correct.** The sample is small and synthetic, so this is a check against known cases and not a general measure of accuracy.

### Finding the Right Chunks

```bash
npm run evaluate:retrieval
```

This measures search results on 23 questions at different similarity thresholds. No fixed threshold separated questions with an answer from questions without one, so questions and searches use the distance from the best match instead. As a result, a search always shows the closest passage, even when the document does not cover the topic. On the 20 questions that have an answer, unrelated chunks dropped from 34 to 3, and no relevant chunk was lost.

### Speed

```bash
npm run measure:timings
```

Results from one run:

| Step                              |        Time |
| --------------------------------- | ----------: |
| Read and split 100,000 characters |     < 0.01s |
| Prepare 10 chunks for search      |       2.05s |
| Summarize 10 chunks               |       4.04s |
| Search                            | 0.44–0.52s  |
| Write an answer                   | 0.70–5.88s  |

The three commands in the last sections call the real Gemini API and use your quota.

## API

| Method | Endpoint                             | Description                               |
| ------ | ------------------------------------ | ----------------------------------------- |
| GET    | `/api/health`                        | Check that the server is running          |
| GET    | `/api/documents`                     | List saved documents                      |
| GET    | `/api/documents/:documentId`         | Get the details of a document             |
| DELETE | `/api/documents/:documentId`         | Delete a document and its history         |
| GET    | `/api/documents/:documentId/history` | Get the question history of a document    |
| POST   | `/api/documents/:documentId/summary` | Summarize a saved document                |
| POST   | `/api/documents/index`               | Upload, process, and save a document      |
| POST   | `/api/documents/ask`                 | Ask a question about a saved document     |
| POST   | `/api/documents/search`              | Search a saved document or uploaded file  |
| POST   | `/api/documents/upload`              | Summarize an uploaded file, without saving |
| POST   | `/api/documents/summary`             | Summarize text                            |

File uploads use multipart form data with a field named `file`. The ask endpoint accepts JSON with `documentId` and `question`.

## Privacy and Security

- **Document text and questions are sent to Google Gemini** for processing. Consider this before uploading sensitive documents.
- Files are checked before they are read. Damaged, password-protected, and oversized files are rejected.
- Document content is treated as untrusted, to reduce the risk of hidden instructions affecting an answer.
- There are no user accounts. The app is meant for one person on a local computer, not for public hosting.

### Data Retention

| Data | Where it is kept | Until when |
| --- | --- | --- |
| Uploaded file | In memory only | Processing ends |
| Extracted text, chunks, and embeddings | `data/documents.json` on your computer | You delete or replace the document |
| Questions, answers, and source passages | `data/documents.json` on your computer | You delete the document, or 50 newer questions are saved |
| Text sent to Gemini | Google's servers | According to Google's terms |

- Replacing a document keeps its question history, including passages from the earlier version. To remove them, delete the document.
- A document whose processing failed also stays saved until you delete it.
- Nothing expires on its own, and there are no automatic backups.
- To remove everything, stop the server and delete `data/documents.json`.

To save the data somewhere else, set `DOCUMENT_STORE_PATH` in `.env` to a full file path.

## Limits

| Limit                         |             Value |
| ----------------------------- | ----------------: |
| File size                     |              5 MB |
| Text per document             | 100,000 characters |
| Question or search length     |  2,000 characters |
| AI requests                   |     15 per minute |
| Saved questions per document  |                50 |

The request limit matches the free tier of Gemini at the time of writing. Google can change its quotas, and may also apply a daily limit.

Known limitations:

- Answers are written by an AI model and sometimes contain small Hebrew wording mistakes. Check important details against the source.
- Scanned PDFs without a text layer are not supported.
- In CSV and Excel files, the first row with content is treated as the header, even if it is a title above the table.
- Excel error values such as `#N/A` are skipped, and cells that contain only a time also show a date from 1899.
- Text and Markdown files must use UTF-8 encoding. CSV files can use UTF-8 or Windows-1255 (Hebrew).
- In a long document, a general question such as "Whose resume is this?" may miss a detail that appears only at the beginning.
- Documents saved by an earlier version may show a missing or partial source location until they are uploaded again.

## Roadmap

- **Version 1.1 (complete):** the features, tests, and documentation described on this page.
- **Version 2.0 (planned):** user accounts, private document libraries, and a database.
- **Ideas for later:** text recognition for scanned documents, follow-up questions, and combined keyword and meaning-based search.

## License

Released under the [ISC License](LICENSE).
