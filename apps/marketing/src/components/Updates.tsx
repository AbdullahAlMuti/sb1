import { useState } from "react";
import { Link } from "react-router-dom";
import { siteConfig } from "@/config/siteConfig";
import { track } from "@/lib/analytics";

const guides = {
  en: [
    "English",
    "Getting started",
    "Import product details with the Chrome extension and review pricing before you list on eBay. The seven-day trial costs $1. Shopify and bundle access are coming soon.",
    "Explore eBay",
    "Compare plans",
  ],
  de: [
    "Deutsch",
    "Erste Schritte",
    "Importieren Sie Produktdaten mit der Chrome-Erweiterung und prüfen Sie die Preise vor dem Einstellen bei eBay. Sieben Tage kosten 1 US-Dollar. Shopify und das Kombipaket sind noch nicht verfügbar.",
    "eBay entdecken",
    "Tarife vergleichen",
  ],
  fr: [
    "Français",
    "Premiers pas",
    "Importez les fiches produit avec l’extension Chrome et vérifiez les prix avant de publier sur eBay. L’essai de sept jours coûte 1 dollar américain. Shopify et l’offre combinée ne sont pas encore disponibles.",
    "Découvrir eBay",
    "Comparer les offres",
  ],
};

export default function Updates() {
  const recipient = siteConfig.footer.email ?? "contact@sellersuit.com";
  const [language, setLanguage] = useState<keyof typeof guides>("en");
  const [, title, description, explore, compare] = guides[language];
  const [email, setEmail] = useState("");
  const [opened, setOpened] = useState(false);
  return (
    <section
      id="updates"
      className="mb-12 grid gap-8 border-b border-border pb-10 text-foreground md:grid-cols-2"
    >
      <div>
        <label className="flex flex-wrap items-center gap-3 text-sm font-medium">
          Quick guide language
          <select
            className="rounded-lg border bg-background p-2"
            value={language}
            onChange={(e) => setLanguage(e.target.value as keyof typeof guides)}
          >
            {Object.entries(guides).map(([k, [name]]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div lang={language} aria-live="polite">
          <h3 className="my-3 text-xl">{title}</h3>
          <p className="text-sm leading-6">{description}</p>
          <div className="mt-4 flex flex-wrap gap-4 text-sm underline underline-offset-4">
            <Link to="/ebay">{explore}</Link>
            <Link to="/pricing">{compare}</Link>
          </div>
        </div>
      </div>
      <div>
        <h3 className="text-xl">Seller guides by email</h3>
        <p className="my-3 text-sm">
          Request updates from our team. Your email app will open for review.
        </p>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            track("updates_draft_requested");
            setOpened(true);
            window.location.href =
              "mailto:" +
              recipient +
              "?subject=SellerSuit%20updates&body=" +
              encodeURIComponent(
                "Please send SellerSuit guides and product updates to " +
                  email.trim() +
                  ".",
              );
          }}
        >
          <input
            className="min-w-0 flex-[1_1_180px] rounded-lg border border-slate-400 bg-background px-3 py-3"
            required
            type="email"
            autoComplete="email"
            aria-label="Email for seller guides"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setOpened(false);
            }}
          />
          <button className="rounded-lg bg-[#23184a] px-4 py-3 text-sm font-medium text-white">
            Create email request
          </button>
        </form>
        {opened && (
          <p role="status" className="mt-3 text-sm">
            Send the draft to finish your request. If your email app didn’t
            open, write to {recipient}.
          </p>
        )}
        <Link
          className="mt-4 inline-block text-sm underline underline-offset-4"
          to="/blog"
        >
          Browse all guides
        </Link>
        <a
          className="ml-5 text-sm underline underline-offset-4"
          href="/rss.xml"
        >
          RSS feed
        </a>
      </div>
    </section>
  );
}
