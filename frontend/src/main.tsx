import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
  configureMovieCatalog,
  createTmdbCatalog,
} from "./services/movieCatalog/movieCatalog";

import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";

import App from "./App";
import "./styles/global.css";
import { configureAuthAdapter } from "./features/auth/auth.service";
import { createSpringAuthAdapter } from "./features/auth/springAuthAdapter";
import { configureAppAccountAdapter } from "./features/app/app.services";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error('SHIORI could not find the root element with id="root".');
}

if (import.meta.env.PROD) {
  configureMovieCatalog(createTmdbCatalog(fetch, "/api/catalog"));
}
const springAuthAdapter = createSpringAuthAdapter();
configureAuthAdapter(springAuthAdapter);
configureAppAccountAdapter(springAuthAdapter);
createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
