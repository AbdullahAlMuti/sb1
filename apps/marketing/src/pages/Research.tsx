import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bookmark, Search } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { SITE_URL, useSeo } from "@/lib/useSeo";
import "./selling.css";
import "./platform-layout.css";

import { sample, summarize, usd } from "@/config/demoCatalog";
const views = {
  products: "Product explorer",
  sellers: "Competitors",
  stores: "Store insights",
  market: "Market insights",
  sourcing: "Suppliers",
  ads: "Ad examples",
  saved: "Shortlist",
};
export default function Research() {
  const [params] = useSearchParams();
  const key = params.get("view");
  const view = Object.keys(views).find((v) => v === key) ?? "products";
  const [search, setSearch] = useState(params.get("q") ?? "");
  useEffect(() => {
    setSearch(params.get("q") ?? "");
  }, [params]);
  const [saved, setSaved] = useState<string[]>([]);
  const [sort, setSort] = useState("sold");
  const results = sample
    .filter(
      (p) =>
        (view !== "saved" || saved.includes(p.title)) &&
        [
          p.title,
          p.seller,
          p.category,
          p.vendor,
          ...(view === "ads" ? [p.ad.format] : []),
        ]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase().trim()),
    )
    .sort((a, b) => (sort === "sold" ? b.sold - a.sold : a.price - b.price));
  const group =
    view === "market"
      ? "category"
      : view === "stores" || view === "sellers"
        ? "seller"
        : null;
  const totals = [
    ...new Set(results.map((p) => (group ? p[group] : p.title))),
  ].map((name) => {
    const rows = results.filter((p) => (group ? p[group] : p.title) === name);
    return {
      name,
      rows,
      ...summarize(rows),
    };
  });
  if (group && sort === "sold") totals.sort((a, b) => b.sold - a.sold);
  useSeo({
    title: "Interactive product research demo | SellerSuit",
    description:
      "Try a sample catalog and explore example store and supplier comparisons.",
    canonical: SITE_URL + "/research",
  });
  return (
    <div className="ss-site">
      <Navbar />
      <main className="ss-section ss-utilities">
        <h1>Product research demo</h1>
        <p className="ss-lead">
          Explore a fictional 30-day catalog. These examples are not live
          marketplace data. Your shortlist resets when you leave.
        </p>
        <nav className="ss-research-tabs" aria-label="Demo views">
          {Object.entries(views).map(([k, label]) => (
            <Link
              key={k}
              aria-current={view === k ? "page" : undefined}
              to={"/research?view=" + k}
              onClick={() => setSearch("")}
            >
              {label}
              {k === "saved" ? " (" + saved.length + ")" : ""}
            </Link>
          ))}
        </nav>
        <div className="ss-lookup">
          <label>
            <Search size={18} />
            <input
              type="search"
              aria-label="Search examples"
              placeholder="Product, category, store or supplier"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Sort examples"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="sold">Most sold</option>
            <option value="price">Lowest price</option>
          </select>
        </div>
        {view === "ads" && (
          <p className="mb-5 text-sm">
            Fictional campaigns. Click rate is clicks divided by impressions.
            Sorting uses the underlying product data.
          </p>
        )}
        <div className="ss-results">
          {totals.map(({ name, rows, sold, sales }) => {
            const p = rows[0],
              selected = saved.includes(name);
            return (
              <article key={name}>
                <div>
                  <h2>{name}</h2>
                  <p>
                    {group
                      ? rows.length + " products"
                      : view === "sourcing"
                        ? p.vendor
                        : p.seller + " · " + p.category}
                  </p>
                </div>
                {view === "ads" ? (
                  <>
                    <div>
                      Ad format<b>{p.ad.format}</b>
                    </div>
                    <div>
                      Impressions
                      <b>{p.ad.impressions.toLocaleString("en-US")}</b>
                    </div>
                    <div>
                      Click rate
                      <b>
                        {((p.ad.clicks / p.ad.impressions) * 100).toFixed(2)}%
                      </b>
                    </div>
                  </>
                ) : view === "sourcing" ? (
                  <>
                    <div>
                      Unit cost<b>{usd.format(p.cost)}</b>
                    </div>
                    <div>
                      Shipping<b>{usd.format(p.shipping)}</b>
                    </div>
                    <div>
                      Combined cost<b>{usd.format(p.cost + p.shipping)}</b>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      {group ? "From" : "Price"}
                      <b>{usd.format(Math.min(...rows.map((r) => r.price)))}</b>
                    </div>
                    <div>
                      Units sold<b>{sold}</b>
                    </div>
                    <div>
                      Gross sales<b>{usd.format(sales)}</b>
                    </div>
                  </>
                )}
                {group ? (
                  <button onClick={() => setSearch(name)}>
                    {view === "stores" ? "View store" : "Filter"}
                  </button>
                ) : (
                  <button
                    aria-label={"Save " + name}
                    aria-pressed={selected}
                    onClick={() =>
                      setSaved(
                        selected
                          ? saved.filter((v) => v !== name)
                          : [...saved, name],
                      )
                    }
                  >
                    <Bookmark
                      size={17}
                      fill={selected ? "currentColor" : "none"}
                    />
                    {selected ? "Saved" : "Save"}
                  </button>
                )}
                {group && search === name && (
                  <p className="col-span-full">
                    {rows.map((r) => r.title).join(" · ")}
                  </p>
                )}
              </article>
            );
          })}
          {!totals.length && (
            <p className="p-8">
              {view === "saved" && !saved.length
                ? "Save a product in the explorer to see it here."
                : "No matching examples. Clear the search to try again."}
            </p>
          )}
        </div>
        <Link className="ss-text" to="/calculator">
          Estimate your own profit →
        </Link>
      </main>
      <Footer />
    </div>
  );
}
