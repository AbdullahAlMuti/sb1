import { useState } from "react";
import { ArrowUpRight, SlidersHorizontal, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { sample, usd } from "@/config/demoCatalog";

export default function EbayPricePreview() {
  const item = sample[0];
  const [price, setPrice] = useState(item.price);
  // Illustrative rate, not an account-specific eBay fee quote.
  const fees = Math.round(price * 13.58) / 100;
  const profit = price - item.cost - item.shipping - fees;
  const margin = (100 * profit) / price;
  return (
    <section
      className="eb-preview"
      aria-label="Interactive eBay profit example"
    >
      <div className="eb-sheet">
        <div className="eb-label">
          <SlidersHorizontal size={17} /> Price simulator <small>Example</small>
        </div>
        <div className="eb-item">
          <img width="98" height="98" src="/camping_lantern.png" alt="" />
          <div>
            <strong>{item.title}</strong>
            <div className="eb-costs">
              <span>
                Item cost <b>{usd.format(item.cost)}</b>
              </span>
              <span>
                Shipping <b>{usd.format(item.shipping)}</b>
              </span>
            </div>
          </div>
        </div>
        <label className="eb-label" htmlFor="eb-price">
          Selling price <strong>{usd.format(price)}</strong>
        </label>
        <input
          type="range"
          id="eb-price"
          min="17.99"
          max="51.99"
          step="0.5"
          value={price}
          aria-valuetext={usd.format(price)}
          onChange={(e) => setPrice(e.target.valueAsNumber)}
          style={{
            backgroundImage:
              "linear-gradient(90deg,#1853d6 " +
              ((price - 17.99) * 100) / 34 +
              "%,#dce5f6 0)",
          }}
        />
        <div className="eb-label eb-fees">
          Example fees (13.58%) <b>{usd.format(fees)}</b>
        </div>
        <div className="eb-totals" aria-live="polite" data-loss={profit < 0}>
          <div>
            {profit < 0 ? "Estimated loss" : "Estimated profit"}
            <strong>{usd.format(Math.abs(profit))}</strong>
          </div>
          <div>
            Margin<strong>{margin.toFixed(1)}%</strong>
          </div>
          <TrendingUp size={34} />
        </div>
        <Link to="/calculator">
          Use your own costs <ArrowUpRight size={16} />
        </Link>
      </div>
    </section>
  );
}
