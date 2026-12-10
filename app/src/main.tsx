import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { installStickyColumns } from "./visualization/stickyColumns";
import "./styles/global.css";
import "./styles/proxima-theme.css"; // must load after global.css

installStickyColumns();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
