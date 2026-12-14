import { useEffect, useRef } from "react";

import PaneButton from "../../components/ui/PaneButton";
import ArenaDemo from "./ArenaDemo";

import "../../styles/landing-sections.css";

const WORKFLOW = [
  {
    title: "Build your taste.",
    copy: "Set your User Preferences and bring your viewing history into your User Dashboard.",
  },
  {
    title: "Shape the shortlist.",
    copy: "Combine manual nominations with AI Fusion suggestions, use Request Ban when needed and freeze the shortlist.",
  },
  {
    title: "Vote privately.",
    copy: "Choose YES, MAYBE or NO, select Priority Picks and confirm your ballot with Vote Lock.",
  },
  {
    title: "Choose together.",
    copy: "Complete Decision Conclusion, use Final Cut when required, confirm the collective winner and plan movie night.",
  },
];

const FEATURES = [
  {
    title: "User Preferences",
    copy: "A personal starting point built around User Preferences and viewing history.",
  },
  {
    title: "AI Fusion",
    copy: "Recommendations shaped by collective preferences, alongside the group’s own nominations.",
  },
  {
    title: "Fairness-aware ranking",
    copy: "Group compatibility forms part of candidate evaluation, bringing different preferences into the decision.",
  },
  {
    title: "Private ballots",
    copy: "Make your own choice before group pressure gets a chance to make it for you.",
  },
  {
    title: "Decision Conclusion",
    copy: "Evaluate the collective result and explore alternatives when a voting round produces no accepted movie, with No Match as an honest possible outcome.",
  },
  {
    title: "Regional availability",
    copy: "After choosing a movie, discover regional streaming options for planning the night.",
  },
];

const FAQS = [
  {
    question: "Can I watch movies inside SHIORI?",
    answer:
      "SHIORI is a movie-discovery and group-decision product. It does not host or stream movies. Playback takes place through the relevant streaming provider.",
  },
  {
    question: "Can other members see my individual votes?",
    answer:
      "Individual ballots remain private during active Cinema Arena voting. Each member can choose YES, MAYBE or NO independently.",
  },
  {
    question: "What does Vote Lock do?",
    answer:
      "It explicitly submits a ballot for validation. In the connected product, a backend acknowledgement locks that ballot for the current round. The landing-page preview simulates that acknowledgement.",
  },
  {
    question: "Can the host choose a different winner?",
    answer:
      "No. Members collectively determine the winning movie, and the backend validates the result. The host confirms the selected movie for movie-night planning without replacing it.",
  },
  {
    question: "What if the group cannot agree?",
    answer:
      "A round with no accepted movies can enter Decision Conclusion and a limited alternative flow. If consensus still cannot be reached, the session can end with No Match.",
  },
  {
    question: "Does liking a movie change my Cinema Arena vote?",
    answer:
      "No. Personal Like, Dislike, Wishlist and Watched actions remain independent of Cinema Arena ballots.",
  },
  {
    question: "Is this Cinema Arena demonstration a live room?",
    answer:
      "No. It uses local sample data, simulated members and scripted outcome examples. It does not create accounts, contact a room backend or calculate authoritative movie results.",
  },
];

export default function LandingSections() {
  const sectionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = sectionsRef.current;
    if (!root) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    if (motion.matches || typeof IntersectionObserver === "undefined") {
      return;
    }

    const animations = new Set<Animation>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;

          observer.unobserve(entry.target);

          if (
            motion.matches ||
            entry.target.contains(document.activeElement) ||
            typeof entry.target.animate !== "function"
          ) {
            continue;
          }

          const animation = entry.target.animate(
            [
              {
                opacity: 0,
                transform: "translateY(18px)",
              },
              {
                opacity: 1,
                transform: "translateY(0)",
              },
            ],
            {
              duration: 550,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            },
          );

          animations.add(animation);

          animation.onfinish = () => {
            animations.delete(animation);
          };
        }
      },
      { threshold: 0.08 },
    );

    for (const element of root.querySelectorAll("[data-reveal]")) {
      observer.observe(element);
    }

    function stopAnimations() {
      if (!motion.matches) return;

      observer.disconnect();

      for (const animation of animations) {
        animation.cancel();
      }

      animations.clear();
    }

    motion.addEventListener("change", stopAnimations);

    return () => {
      observer.disconnect();
      motion.removeEventListener("change", stopAnimations);

      for (const animation of animations) {
        animation.onfinish = null;
        animation.cancel();
      }

      animations.clear();
    };
  }, []);

  return (
    <div ref={sectionsRef} className="landing-sections">
      <section
        className="landing-section landing-problem"
        aria-labelledby="problem-title"
      >
        <div className="landing-container landing-problem-grid">
          <div data-reveal="">
            <p className="landing-eyebrow">From scrolling to choosing</p>
            <h2 id="problem-title" className="landing-section-title">
              The hardest part of movie night?
              <span>Picking the movie.</span>
            </h2>
            <p className="landing-section-copy">
              Different preferences. Different watchlists. Another evening spent
              looking for something everyone can enjoy.
            </p>
            <p className="landing-section-copy">
              SHIORI brings those tastes into one shared process—from the first
              suggestion to the collective choice.
            </p>
          </div>

          <div className="landing-taste-map" aria-hidden="true" data-reveal="">
            <div className="landing-taste-inputs">
              <span>Slow-burn stories</span>
              <span>Big adventures</span>
              <span>Something unexpected</span>
            </div>
            <div className="landing-taste-connection" />
            <div className="landing-taste-result">
              <span>Different tastes.</span>
              <strong>One shared decision.</strong>
            </div>
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        className="landing-section"
        aria-labelledby="workflow-title"
        tabIndex={-1}
      >
        <div className="landing-container">
          <div className="landing-section-heading" data-reveal="">
            <p className="landing-eyebrow">How it works</p>
            <h2 id="workflow-title" className="landing-section-title">
              Your taste.
              <span>A collective choice.</span>
            </h2>
          </div>

          <ol className="landing-workflow">
            {WORKFLOW.map((step, index) => (
              <li key={step.title} data-reveal="">
                <span className="landing-step-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        id="cinema-arena"
        className="landing-section landing-arena-section"
        aria-labelledby="arena-title"
        tabIndex={-1}
      >
        <div className="landing-container">
          <div className="landing-section-heading" data-reveal="">
            <p className="landing-eyebrow">Cinema Arena</p>
            <h2 id="arena-title" className="landing-section-title">
              Put your next movie night
              <span>to a vote.</span>
            </h2>
            <p className="landing-section-copy">
              Shape a sample deck, try a private ballot and explore how a group
              moves toward a final choice.
            </p>
          </div>

          <ArenaDemo />
        </div>
      </section>

      <section
        id="features"
        className="landing-section"
        aria-labelledby="features-title"
        tabIndex={-1}
      >
        <div className="landing-container">
          <div className="landing-section-heading" data-reveal="">
            <p className="landing-eyebrow">The SHIORI approach</p>
            <h2 id="features-title" className="landing-section-title">
              Built around
              <span>different tastes.</span>
            </h2>
            <p className="landing-section-copy">
              The product experience combines personal discovery with a shared
              decision process.
            </p>
          </div>

          <div className="landing-feature-grid">
            {FEATURES.map((feature, index) => (
              <article
                key={feature.title}
                className="landing-feature"
                data-reveal=""
              >
                <span className="landing-feature-index">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3>{feature.title}</h3>
                <p>{feature.copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        id="faq"
        className="landing-section"
        aria-labelledby="faq-title"
        tabIndex={-1}
      >
        <div className="landing-container landing-faq-grid">
          <div data-reveal="">
            <p className="landing-eyebrow">A few answers</p>
            <h2 id="faq-title" className="landing-section-title">
              Before the
              <span>opening credits.</span>
            </h2>
          </div>

          <div className="landing-faq-list">
            {FAQS.map((item) => (
              <details key={item.question}>
                <summary>
                  {item.question}
                  <span aria-hidden="true">+</span>
                </summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function LandingFooter() {
  return (
    <footer className="landing-footer">
      <div className="landing-container">
        <div className="landing-footer-invitation">
          <div>
            <p className="landing-eyebrow">Your next movie night</p>
            <h2 className="landing-section-title">
              Make room
              <span>for every taste.</span>
            </h2>
          </div>

          <PaneButton href="#cinema-arena">Try the Cinema Arena preview</PaneButton>
        </div>

        <div className="landing-footer-bottom">
          <a
            className="landing-footer-brand"
            href="#home"
            aria-label="SHIORI home"
          >
            SHIORI <span aria-hidden="true">栞</span>
          </a>

          <nav aria-label="Footer navigation">
            <a href="#how-it-works">How It Works</a>
            <a href="#cinema-arena">Cinema Arena</a>
            <a href="#features">Features</a>
            <a href="#faq">FAQ</a>
          </nav>

          <p>
            Academic product preview.
            <br />
            SHIORI helps you choose movies; it does not stream them.
          </p>
        </div>
      </div>
    </footer>
  );
}
