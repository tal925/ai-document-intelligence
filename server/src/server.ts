import app from "./app.js";
import { failInterruptedDocuments } from "./services/documentStore.js";

const PORT = 3000;

failInterruptedDocuments();

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
