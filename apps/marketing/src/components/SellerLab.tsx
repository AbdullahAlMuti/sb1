import { useState } from "react";
import { CalendarDays, Download } from "lucide-react";
import { sample, usd } from "@/config/demoCatalog";
import "./discovery.css";

const examples = sample
  .slice(0, 3)
  .map((p) => [p.title, p.price, p.cost, p.shipping].join(", "))
  .join("\n");
const value = (v: string) =>
  v.trim() !== "" && Number.isFinite(Number(v)) && Number(v) >= 0;

export default function SellerLab() {
  const [lines, setLines] = useState(examples);
  const [spend, setSpend] = useState("100");
  const [revenue, setRevenue] = useState("350");
  const [fees, setFees] = useState("4");
  const [target, setTarget] = useState("10");
  const [date, setDate] = useState("");
  const [days, setDays] = useState("14");
  const valid = value(fees) && value(target);
  const rows = lines
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const [name, price, cost, shipping, ...extra] = line
        .split(",")
        .map((v) => v.trim());
      if (
        !valid ||
        !name ||
        extra.length ||
        ![price, cost, shipping].every((v) => v != null && value(v))
      )
        return null;
      const net =
        Math.round(
          (Number(price) - Number(cost) - Number(shipping) - Number(fees)) *
            100,
        ) / 100;
      return { name, net };
    });
  const lead = Number(days);
  const start =
    date &&
    date.length === 10 &&
    date >= "1900-01-01" &&
    value(days) &&
    Number.isInteger(lead) &&
    lead <= 365
      ? new Date(date + "T00:00:00Z")
      : null;
  if (start) start.setUTCDate(start.getUTCDate() - lead);
  const day = start?.toISOString().slice(0, 10).replace(/-/g, "");
  const calendar = day
    ? [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//SellerSuit//Planning//EN",
        "BEGIN:VEVENT",
        "UID:" + day + "-review@sellersuit.com",
        "DTSTAMP:" +
          new Date().toISOString().replace(/[-:]/g, "").split(".")[0] +
          "Z",
        "DTSTART;VALUE=DATE:" + day,
        "SUMMARY:Start listing preparation",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n")
    : "";
  return (
    <div className="ss-editors">
      <section id="roas" className="col-span-full">
        <h2>Return on ad spend</h2>
        <div className="ss-fields">
          <label>
            Ad spend ($)
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={spend}
              onChange={(e) => setSpend(e.target.value)}
            />
          </label>
          <label>
            Attributed sales ($)
            <input
              type="number"
              min="0"
              step="0.01"
              value={revenue}
              onChange={(e) => setRevenue(e.target.value)}
            />
          </label>
        </div>
        <p aria-live="polite">
          {value(spend) && Number(spend) > 0 && value(revenue)
            ? "ROAS: " +
              (Number(revenue) / Number(spend)).toFixed(2) +
              "x. This measures revenue per dollar of ad spend, before costs."
            : "Enter positive ad spend and nonnegative sales."}
        </p>
      </section>
      <section id="batch">
        <h2>Bulk profit check</h2>
        <label htmlFor="batch-input">
          Name, sale price, item cost, shipping (USD)
        </label>
        <textarea
          id="batch-input"
          value={lines}
          onChange={(e) => setLines(e.target.value)}
          maxLength={12000}
          placeholder="One product per line"
        />
        <div className="ss-fields">
          <label>
            Fees per item ($)
            <input
              type="number"
              min="0"
              step="0.01"
              value={fees}
              onChange={(e) => setFees(e.target.value)}
            />
          </label>
          <label>
            Target profit ($)
            <input
              type="number"
              min="0"
              step="0.01"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
        </div>
        <div aria-live="polite">
          {!valid ? (
            <p>Enter nonnegative fees and target.</p>
          ) : (
            rows.map((r, i) =>
              r ? (
                <div key={i} className="ss-check-row">
                  <span>{r.name}</span>
                  <b>{usd.format(r.net)}</b>
                  <span>
                    {r.net >= Number(target) ? "Meets target" : "Below target"}
                  </span>
                </div>
              ) : (
                <p key={i}>
                  Row {i + 1} needs a name and three nonnegative amounts.
                </p>
              ),
            )
          )}
        </div>
      </section>
      <section id="calendar">
        <h2>Listing calendar</h2>
        <p>
          Work back from a seasonal event or launch to schedule preparation.
        </p>
        <div className="ss-fields">
          <label>
            Target date
            <input
              type="date"
              min="1900-01-01"
              max="9999-12-31"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Lead time in days
            <input
              type="number"
              min="0"
              max="365"
              value={days}
              onChange={(e) => setDays(e.target.value)}
            />
          </label>
        </div>
        {start && day ? (
          <>
            <p aria-live="polite">
              <CalendarDays className="inline" size={18} /> Start by{" "}
              <b>
                {start.toLocaleDateString("en-US", {
                  dateStyle: "long",
                  timeZone: "UTC",
                })}
              </b>
            </p>
            <a
              className="ss-button"
              download="sellersuit-prep.ics"
              href={
                "data:text/calendar;charset=utf-8," +
                encodeURIComponent(calendar)
              }
            >
              <Download size={16} />
              Download calendar event
            </a>
          </>
        ) : (
          <p>Choose a date and a lead time from 0 to 365 days.</p>
        )}
      </section>
    </div>
  );
}
