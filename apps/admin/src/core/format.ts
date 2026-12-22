import { format, isThisYear } from "date-fns";

export const day = (value: string | null | undefined) => {
  if (!value) return "–";
  const d = new Date(value);
  return format(d, isThisYear(d) ? "MMM d" : "MMM d, yyyy");
};

export const num = (value: number | null | undefined) => (value == null ? "–" : value.toLocaleString("en-US"));
