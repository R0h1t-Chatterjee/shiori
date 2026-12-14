import { useEffect, useState } from "react";
import { Link } from "react-router";
import { getAuthAdapter } from "./auth.service";
import type { RegistrationTerms } from "./auth.types";
import "../../styles/auth.css";

export default function TermsPage() {
  const [terms, setTerms] = useState<RegistrationTerms | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const load = getAuthAdapter()?.getRegistrationTerms;
    if (!load) {
      setUnavailable(true);
      return () => controller.abort();
    }
    void load(controller.signal).then(setTerms).catch(() => {
      if (!controller.signal.aborted) setUnavailable(true);
    });
    return () => controller.abort();
  }, []);

  return (
    <main className="prism-terms-document" aria-labelledby="terms-title">
      <article>
        <p className="prism-eyebrow">SHIORI · ACCOUNT TERMS</p>
        <h1 id="terms-title">Terms of use</h1>
        {terms?.developmentOnly ? (
          <>
            <p><strong>Development-only acceptance fixture</strong></p>
            <p>{terms.notice}</p>
            <p>Version: <code>{terms.version}</code></p>
            <p>No production legal terms are published in this environment.</p>
          </>
        ) : unavailable ? (
          <p role="status">Published terms are unavailable. Account creation is currently closed.</p>
        ) : terms ? (
          <p role="status">Terms version <code>{terms.version}</code>: {terms.notice}</p>
        ) : (
          <p role="status">Loading the currently presented terms…</p>
        )}
        <Link className="prism-text-button" to="/register">Return to account creation</Link>
      </article>
    </main>
  );
}
