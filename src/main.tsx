import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { LanguageProvider, readLanguage } from "./i18n";
import "./styles.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error("#root が見つかりません");
}

createRoot(container).render(
  <StrictMode>
    <LanguageProvider initial={readLanguage(window.location.search)}>
      <App />
    </LanguageProvider>
  </StrictMode>,
);
