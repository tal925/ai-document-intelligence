# DocuMind Client

The React interface of DocuMind. For the full setup, including the server and the API key, see the [main README](../README.md).

## Commands

Run these from the `client` folder:

| Command           | What it does                                    |
| ----------------- | ----------------------------------------------- |
| `npm run dev`     | Start the app for development                   |
| `npm test`        | Run the client tests                            |
| `npm run lint`    | Check the code style                            |
| `npm run build`   | Check types and create a production build       |
| `npm run preview` | Preview the interface of the production build   |

In development, requests to `/api` are forwarded to the server at `http://127.0.0.1:3000`, so start the server first.

## Structure

```text
src/App.tsx            Main page and shared state
src/components/        Panels, dialog, and messages
src/services/          Requests to the server
src/i18n.ts            Hebrew and English text
src/errorMessages.ts   Clear messages for server errors
```

To add or change text in the interface, update both languages in `src/i18n.ts`.
