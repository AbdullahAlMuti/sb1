import { useState } from "react";
import { Link } from "react-router-dom";
import SellerLab from "@/components/SellerLab";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { SITE_URL, useSeo } from "@/lib/useSeo";
import "./selling.css";
import "./platform-layout.css";

export default function Tools() {
  useSeo({
    title: "Free title and keyword tools | SellerSuit",
    description:
      "Check listing title length, organize keywords and estimate costs before listing.",
    canonical: SITE_URL + "/tools",
  });
  const [title, setTitle] = useState("");
  const [input, setInput] = useState("");
  const [copied, setCopied] = useState("");
  const clean = title.trim().replace(/\s+/g, " ");
  const phrases = [
    ...new Set(
      input
        .split(/[,;\n]/)
        .map((v) => v.trim().replace(/\s+/g, " ").toLowerCase())
        .filter(Boolean),
    ),
  ];
  const count = Array.from(clean).length;
  const missing = phrases.filter((p) => !clean.toLowerCase().includes(p));
  return (
    <div className="ss-site">
      <Navbar />
      <main className="ss-section ss-utilities">
        <h1>Free listing tools</h1>
        <p className="ss-lead">
          Check a title and organize your keywords. Your text stays in this
          browser.
        </p>
        <div className="ss-editors">
          <section id="title">
            <h2>
              <label htmlFor="listing">Title checker</label>
            </h2>
            <textarea
              id="listing"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setCopied("");
              }}
              placeholder="Example: Rechargeable LED camping lantern"
            />
            <p aria-live="polite">
              {count} / 80 characters ·{" "}
              {count > 80
                ? "Shorten by " + (count - 80)
                : 80 - count + " remaining"}
            </p>
            <button
              className="ss-button ss-primary"
              disabled={!clean}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(clean);
                  setCopied("Copied");
                } catch {
                  setCopied("Select the title to copy manually");
                }
              }}
            >
              {copied || "Copy clean title"}
            </button>
          </section>
          <section id="keywords">
            <h2>
              <label htmlFor="terms">Keyword organizer</label>
            </h2>
            <textarea
              id="terms"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Separate keywords with commas or new lines"
            />
            <p aria-live="polite">
              {phrases.length} unique · {missing.length} missing from title
            </p>
            <div className="flex flex-wrap gap-2">
              {phrases.map((p) => (
                <button
                  key={p}
                  disabled={!missing.includes(p)}
                  onClick={() => {
                    setTitle((clean + " " + p).trim());
                    setCopied("");
                  }}
                >
                  {missing.includes(p) ? "+ " : "✓ "}
                  {p}
                </button>
              ))}
            </div>
          </section>
        </div>
        <SellerLab />
        <div className="ss-actions">
          <Link to="/calculator" className="ss-button">
            Profit calculator →
          </Link>
          <Link className="ss-button" to="/resources/ebay-fees-calculator">
            eBay fee calculator →
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
