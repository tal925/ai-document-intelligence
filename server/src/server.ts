import app from "./app.js";
import { failInterruptedDocuments } from "./services/documentStore.js";

const PORT = 3000;

app.listen(PORT, "127.0.0.1", (error?: Error) => {
  if (error) throw error;

  failInterruptedDocuments();
  console.log(`Server is running on port ${PORT}`);
});
