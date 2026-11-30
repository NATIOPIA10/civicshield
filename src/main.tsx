import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { I18nextProvider } from "react-i18next";
import i18n from "./i18n";
import App from "./App";
import "./index.css";
import "./styles/ethiopic.css"; // load Ethiopic font (only applied when lang=am)

const updateDocumentLanguage = (lng: string = i18n.language) => {
  document.documentElement.lang = lng;
  document.title = i18n.t("metadata.title");
  const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (description) description.content = i18n.t("metadata.description");
};

i18n.on("languageChanged", updateDocumentLanguage);
i18n.on("initialized", () => updateDocumentLanguage());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </I18nextProvider>
  </StrictMode>
);
