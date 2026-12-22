import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Layers,
  Search,
  Store,
  TrendingUp,
} from "lucide-react";
import { Link } from "react-router-dom";
import { sample, summarize, usd } from "@/config/demoCatalog";
import { track } from "@/lib/analytics";
import type { Platform } from "@/config/platforms";
import "./discovery.css";

const routes = [
  [
    "Beginners",
    "Prepare your first listing",
    "Start with one product. Check costs and shipping, write a descriptive title, then review the draft before publishing.",
    "Follow the walkthrough",
    "/how-it-works",
  ],
  [
    "eBay sellers",
    "Plan a batch of listings",
    "Compare prices, organize product variations and check how many listing credits you have before sending a batch to eBay.",
    "Explore bulk listing",
    "/ebay#bulk",
  ],
  [
    "Shopify stores",
    "Research a store concept",
    "Compare sample storefronts, study their product mix and save ideas in the demo. The Shopify workspace is in development.",
    "Explore sample stores",
    "/research?view=stores",
  ],
  [
    "Resellers",
    "Decide what to restock",
    "Compare units sold by category and review the cost of replacing stock. Check the margin on your own prices before reordering.",
    "View category reports",
    "/research?view=market",
  ],
  [
    "Supplier sourcing",
    "Check the delivered cost",
    "A lower unit cost can be offset by shipping. Compare supplier costs and check your fulfillment terms before listing.",
    "Compare sample suppliers",
    "/research?view=sourcing",
  ],
];

export function SellerPath({ platform }: { platform?: Platform }) {
  const [choice, choose] = useState(
    platform === "shopify" ? 2 : platform === "ebay" ? 1 : 0,
  );
  const [, title, text, action, path] = routes[choice];
  return (
    <section className="ss-section ss-path" id="seller-guide">
      <p className="ss-eyebrow">Seller guide</p>
      <h2>Where are you in your selling journey?</h2>
      <div className="ss-options" role="group" aria-label="Seller type">
        {routes.map(([label], i) => (
          <button
            key={label}
            aria-pressed={choice === i}
            onClick={() => {
              choose(i);
              track("seller_path_selected", { label });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="ss-path-content" aria-live="polite">
        <div>
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
        <Link to={path} className="ss-button ss-primary">
          {action} <ArrowRight size={17} />
        </Link>
      </div>
    </section>
  );
}

const sources = [
  [
    "eBay",
    "Your store",
    "Listings and orders come from your connected eBay account. The dashboard reflects the latest completed sync. Check the sync status before acting on changes.",
    "/ebay#dashboard",
    "See dashboard example",
  ],
  [
    "Suppliers",
    "Product details",
    "The Chrome extension reads the Amazon or Walmart page you open. Check variants, shipping, price and availability again before publishing.",
    "/ebay#extension",
    "See the import process",
  ],
  [
    "Estimates",
    "Profit estimates",
    "Compare your selling price with product cost, shipping and estimated fees. Advertising, taxes and returns can change the amount you keep.",
    "/calculator",
    "Calculate a margin",
  ],
  [
    "Research demo",
    "Illustrative data",
    "These examples use a fixed, fictional 30-day catalog. Store names, ad examples and sales figures do not represent real sellers. They do not update live.",
    "/research",
    "Try sample research",
  ],
  [
    "Shopify",
    "Preview only",
    "The planned workspace is shown with illustrative store data. It does not connect to a Shopify account or collect transactions.",
    "/shopify",
    "Preview Shopify",
  ],
];

export function MarketReport() {
  const [selected, set] = useState(0);
  const [metric, metricSet] = useState<"sold" | "sales">("sold");
  const [, heading, copy, path, action] = sources[selected];
  const groups = [...new Set(sample.map((p) => p.category))]
    .map((category) => ({
      category,
      ...summarize(sample.filter((p) => p.category === category)),
    }))
    .sort((a, b) => b[metric] - a[metric]);
  return (
    <section className="ss-report-zone" id="reports">
      <div className="ss-section">
        <div className="ss-report-grid">
          <div>
            <p className="ss-eyebrow">Data sources</p>
            <h2>Where the numbers come from</h2>
            <div className="ss-options" role="group" aria-label="Data source">
              {sources.map(([label], i) => (
                <button
                  key={label}
                  aria-pressed={selected === i}
                  onClick={() => set(i)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              <h3>{heading}</h3>
              <p>{copy}</p>
              <Link to={path} className="ss-text">
                {action} →
              </Link>
            </div>
          </div>
          <article className="ss-report-example">
            <span className="ss-eyebrow">Sample report · 30 days</span>
            <h3>Sales by category</h3>
            <div className="ss-options" role="group" aria-label="Report metric">
              <button
                aria-pressed={metric === "sold"}
                onClick={() => metricSet("sold")}
              >
                Units sold
              </button>
              <button
                aria-pressed={metric === "sales"}
                onClick={() => metricSet("sales")}
              >
                Gross sales
              </button>
            </div>
            <div aria-live="polite">
              {groups.map((g) => (
                <Link
                  className="ss-bar"
                  key={g.category}
                  to={
                    "/research?view=market&q=" + encodeURIComponent(g.category)
                  }
                >
                  <span>
                    {g.category}{" "}
                    <strong>
                      {metric === "sales" ? usd.format(g.sales) : g.sold}
                    </strong>
                  </span>
                  <i
                    style={{
                      width: (g[metric] * 100) / groups[0][metric] + "%",
                    }}
                  />
                </Link>
              ))}
            </div>
            <p>Fictional examples. Select a category to explore it.</p>
          </article>
        </div>
      </div>
    </section>
  );
}

const lessons = [
  {
    title: "Check a product before sourcing",
    icon: Search,
    body: "A lantern sells for $34.99 in the demo. Its $16 unit cost and $4 shipping leave $14.99 before selling fees and other expenses.",
    action: "Find the lantern",
    path: "/research?q=lantern",
    steps: [
      "Compare supplier costs",
      "Include shipping",
      "Check the selling fee",
    ],
  },
  {
    title: "Compare the right stores",
    icon: Store,
    body: "A shop with high sales may carry a different product mix. Compare stores in the same category, then look at units sold as well as revenue.",
    action: "Open store comparison",
    path: "/research?view=stores",
    steps: [
      "Choose a category",
      "Compare sales and units",
      "Review individual products",
    ],
  },
  {
    title: "Review a batch before listing",
    icon: Layers,
    body: "Use your own costs to compare several products at once. Check the proceeds left after fees and shipping, and flag items below your target.",
    action: "Run a batch check",
    path: "/tools#batch",
    steps: [
      "Enter your prices",
      "Set a target profit",
      "Review low-profit products",
    ],
  },
  {
    title: "Plan around selling seasons",
    icon: TrendingUp,
    body: "Pick a target date, then count back from it to allow time for sourcing, product checks and listing preparation.",
    action: "Build your calendar",
    path: "/tools#calendar",
    steps: [
      "Choose your target date",
      "Allow supplier lead time",
      "Schedule the listing review",
    ],
  },
];
export function GuideCarousel() {
  const [index, setIndex] = useState(0);
  const current = lessons[index];
  const Icon = current.icon;
  function move(next: number) {
    const i = (next + lessons.length) % lessons.length;
    setIndex(i);
    track("lesson_viewed", { lesson: i + 1 });
  }
  return (
    <section
      id="academy"
      className="ss-section ss-lessons"
      aria-label="Seller lessons"
      aria-roledescription="carousel"
    >
      <p className="ss-eyebrow">SellerSuit Academy</p>
      <h2>Learn with real tasks</h2>
      <div className="ss-lesson">
        <div aria-live="polite">
          <span>
            Lesson {index + 1} of {lessons.length}
          </span>
          <h3>{current.title}</h3>
          <p>{current.body}</p>
          <Link className="ss-text" to={current.path}>
            {current.action} →
          </Link>
        </div>
        <div className="ss-lesson-list">
          <Icon size={33} />
          {current.steps.map((step) => (
            <p key={step}>
              <Check size={17} />
              {step}
            </p>
          ))}
        </div>
      </div>
      <div className="ss-options">
        <button aria-label="Previous lesson" onClick={() => move(index - 1)}>
          <ArrowLeft size={18} />
        </button>
        {lessons.map(({ title }, i) => (
          <button
            key={title}
            aria-label={title}
            aria-pressed={i === index}
            onClick={() => move(i)}
          >
            {i + 1}
          </button>
        ))}
        <button aria-label="Next lesson" onClick={() => move(index + 1)}>
          <ArrowRight size={18} />
        </button>
      </div>
    </section>
  );
}

export function ClosingOffer({ preview }: { preview: boolean }) {
  return (
    <section className="ss-closing">
      <h2>{preview ? "Get a launch update" : "Ready to list on eBay?"}</h2>
      <p>
        {preview
          ? "Send an email request to hear when access opens."
          : "Try the listing workflow for seven days with a one-time $1 payment."}
      </p>
      {preview ? (
        <a className="ss-button" href="#interest">
          Request updates <ArrowRight size={18} />
        </a>
      ) : (
        <Link
          className="ss-button"
          to="/signup?plan=trial"
          onClick={() => track("cta_plan_trial", { source: "closing" })}
        >
          Start $1 trial <ArrowRight size={18} />
        </Link>
      )}
    </section>
  );
}
