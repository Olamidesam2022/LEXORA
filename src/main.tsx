import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { migrateLegacyStorageKeys } from "./lib/storage-migration";

migrateLegacyStorageKeys();

createRoot(document.getElementById("root")!).render(<App />);
