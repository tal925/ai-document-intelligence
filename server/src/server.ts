import app from "./app.js";
import { failInterruptedDocuments } from "./services/documentStore.js";

const PORT = 3000;

// Start the server
app.listen(PORT, (error?: Error) => {
  // For example, when another server already uses the port.
  if (error) throw error;

  // Only a server that really started may change document statuses.
  failInterruptedDocuments();
  console.log(`Server is running on port ${PORT}`);
});
