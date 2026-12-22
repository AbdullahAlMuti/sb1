import { useState } from "react";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Store,
  Search,
  Bookmark,
  Layers,
} from "lucide-react";
import { track } from "@/lib/analytics";
import type { Platform } from "@/config/platforms";

const panels = {
  Overview: {
    icon: LayoutDashboard,
    chart: "Sales over time",
    values: [
      ["Total sales", "$24,860"],
      ["Orders", "486"],
      ["Est. profit", "$6,274"],
    ],
  },
  Listings: {
    icon: Package,
    chart: "Active listings",
    values: [
      ["Active", "382"],
      ["Drafts", "24"],
      ["Out of stock", "8"],
    ],
  },
  Orders: {
    icon: ShoppingCart,
    chart: "Orders received",
    values: [
      ["Orders", "486"],
      ["Shipped", "453"],
      ["To ship", "33"],
    ],
  },
  Research: {
    icon: Search,
    chart: "Products discovered",
    values: [
      ["Products", "1,284"],
      ["Stores", "96"],
      ["Saved", "174"],
    ],
  },
  Stores: {
    icon: Store,
    chart: "Store activity",
    values: [
      ["Stores", "96"],
      ["Categories", "12"],
      ["New finds", "27"],
    ],
  },
  Shortlist: {
    icon: Bookmark,
    chart: "Products saved",
    values: [
      ["Saved", "174"],
      ["Reviewed", "110"],
      ["To review", "64"],
    ],
  },
  Workspaces: {
    icon: Layers,
    chart: "eBay sales over time",
    values: [
      ["eBay sales", "$24,860"],
      ["Stores tracked", "96"],
      ["Saved items", "174"],
    ],
  },
};
type Panel = keyof typeof panels;
const menus: Record<Platform, Panel[]> = {
  ebay: ["Overview", "Listings", "Orders"],
  shopify: ["Research", "Stores", "Shortlist"],
  both: ["Workspaces", "Overview", "Research"],
};

export default function SellerDemo({ platform }: { platform: Platform }) {
  const [tab, setTab] = useState(menus[platform][0]);
  const panel = panels[tab];
  const sample =
    platform === "ebay" ? "Sample data" : "Concept preview · Coming soon";
  const points = Array.from({ length: 30 }, (_, i) => [
    i * 24,
    120 - i * 3 + Math.sin(i * 1.38 + tab.length) * 13 + Math.cos(i * 0.55) * 8,
  ]);
  const line = points.reduce(
    (path, [x, y], i) =>
      i
        ? path + ` C${x - 12} ${points[i - 1][1]} ${x - 12} ${y} ${x} ${y}`
        : `M${x} ${y}`,
    "",
  );
  return (
    <section className="ss-frame" aria-label="Interactive dashboard example">
      <div className="ss-demo">
        <aside>
          <div className="ss-brand">
            <img src="/logo.png" width="24" height="24" alt="" />
            SellerSuit
          </div>
          <div className="ss-tools" role="group" aria-label="Dashboard preview">
            {menus[platform].map((key) => {
              const Icon = panels[key].icon;
              return (
                <button
                  key={key}
                  aria-pressed={tab === key}
                  onClick={() => {
                    setTab(key);
                    track("preview_selected", { platform, tab: key });
                  }}
                >
                  <Icon size={17} aria-hidden />
                  {platform === "both" && key !== "Workspaces"
                    ? key === "Overview"
                      ? "eBay"
                      : "Shopify"
                    : key}
                </button>
              );
            })}
          </div>
        </aside>
        <div className="ss-report" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <h2>{tab}</h2>
            <span>{sample}</span>
          </div>
          <dl>
            {panel.values.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="ss-chart">
            <div className="flex justify-between gap-1">
              <strong>{panel.chart}</strong>
              <span>Last 30 days</span>
            </div>
            <svg
              viewBox="0 0 696 154"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="ss-fill" x2="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".24" />
                  <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
                </linearGradient>
              </defs>
              {[10, 55, 100, 145].map((y) => (
                <path
                  key={y}
                  d={`M0 ${y}H696`}
                  stroke="#dfe6f0"
                  strokeDasharray="4 4"
                />
              ))}
              <path d={line + " V154 H0Z"} fill="url(#ss-fill)" />
              <path
                d={line}
                stroke="currentColor"
                fill="none"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
