import { useState } from "react";
import { siteConfig } from "@/config/siteConfig";
import "./discovery.css";

export default function PlanComparison({ yearly }: { yearly: boolean }) {
  const [amount, setAmount] = useState("300");
  const { tiers } = siteConfig.pricing;
  const plans = tiers.filter((t) => !t.oneTime);
  const volume = Number(amount);
  const match = plans.find((p) => (p.limits?.listings ?? 0) >= volume);
  return (
    <section className="ss-comparison">
      <h2>Which plan fits your catalog?</h2>
      <label>
        Active listings{" "}
        <input
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          min={1}
        />
      </label>
      <p aria-live="polite">
        {!Number.isInteger(volume) || volume < 1
          ? "Enter a positive whole number."
          : match
            ? match.name +
              " covers this listing count. Check the other limits below."
            : "Contact us about a larger catalog."}
      </p>
      <details>
        <summary>Compare subscription limits</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Included</th>
              {plans.map((p) => (
                <th key={p.slug} scope="col">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(["listings", "orders", "aiCredits"] as const).map((key, i) => (
              <tr key={key}>
                <th scope="row">
                  {
                    ["Active listings", "Auto-orders / mo", "AI credits / mo"][
                      i
                    ]
                  }
                </th>
                {plans.map((p) => (
                  <td key={p.slug}>
                    {p.limits
                      ? (p.limits[key]?.toLocaleString("en-US") ?? "Unlimited")
                      : "N/A"}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row">{yearly ? "Annual" : "Monthly"} price</th>
              {plans.map((p) => (
                <td key={p.slug}>
                  ${yearly ? p.priceYearly.toFixed(2) : p.priceMonthly}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        <p>
          The one-time trial is separate. Yearly prices cover twelve months,
          paid upfront.
        </p>
      </details>
    </section>
  );
}
