import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App, { Footer, Header } from "./App.tsx";
import { PrivacyPage, TermsPage } from "./Legal.tsx";
import "./index.css";

// A tiny router: the legal pages have their own addresses, everything else is the homepage.
const path = window.location.pathname.replace(/\/+$/, "");
const page =
  path === "/privacy" ? (
    <>
      <Header />
      <main>
        <PrivacyPage />
      </main>
      <Footer />
    </>
  ) : path === "/terms" ? (
    <>
      <Header />
      <main>
        <TermsPage />
      </main>
      <Footer />
    </>
  ) : (
    <App />
  );

createRoot(document.getElementById("root")!).render(<StrictMode>{page}</StrictMode>);
