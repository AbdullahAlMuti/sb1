// Fictional data shared by the marketing report and interactive explorer.
export const sample = [
  {
    title: "LED camping lantern",
    ad: { format: "Video", impressions: 9200, clicks: 210 },
    seller: "Summit Goods",
    category: "Outdoors",
    price: 34.99,
    sold: 142,
    cost: 16,
    shipping: 4,
    vendor: "Trail Supply",
  },
  {
    title: "Folding camp chair",
    ad: { format: "Image", impressions: 8400, clicks: 164 },
    seller: "Summit Goods",
    category: "Outdoors",
    price: 42,
    sold: 85,
    cost: 24,
    shipping: 7,
    vendor: "Trail Supply",
  },
  {
    title: "Camping lantern set",
    ad: { format: "Carousel", impressions: 6700, clicks: 195 },
    seller: "North & Pine",
    category: "Outdoors",
    price: 48,
    sold: 94,
    cost: 26,
    shipping: 6,
    vendor: "Camp Co.",
  },
  {
    title: "Steel travel mug",
    ad: { format: "Video", impressions: 9100, clicks: 203 },
    seller: "North & Pine",
    category: "Kitchen",
    price: 22,
    sold: 230,
    cost: 9,
    shipping: 4,
    vendor: "House Supply",
  },
  {
    title: "Rechargeable desk lamp",
    ad: { format: "Image", impressions: 7000, clicks: 140 },
    seller: "Studio Home",
    category: "Lighting",
    price: 39,
    sold: 208,
    cost: 20,
    shipping: 5,
    vendor: "Home Light",
  },
  {
    title: "Glass coffee server",
    ad: { format: "Carousel", impressions: 8200, clicks: 230 },
    seller: "Studio Home",
    category: "Kitchen",
    price: 32,
    sold: 110,
    cost: 17,
    shipping: 5,
    vendor: "House Supply",
  },
];

export const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function summarize(items: typeof sample) {
  return {
    sold: items.reduce((total, p) => total + p.sold, 0),
    sales: items.reduce((total, p) => total + p.price * p.sold, 0),
  };
}
