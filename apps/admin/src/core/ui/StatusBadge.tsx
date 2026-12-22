import { cn } from "@repo/ui/lib/utils";

export type Tone = "green" | "amber" | "red" | "blue" | "gray";

const dots: Record<Tone, string> = {
  green: "bg-green-600 dark:bg-green-400",
  amber: "bg-amber-500",
  red: "bg-red-600 dark:bg-red-400",
  blue: "bg-blue-600 dark:bg-blue-400",
  gray: "bg-neutral-400",
};

const tones: [RegExp, Tone][] = [
  [/^(healthy|connected|completed|active|success|published|on user page)$/, "green"],
  [/^(warning|reconnect|must sell)/, "amber"],
  [/^(failed|error|critical|suspended)$/, "red"],
  [/^(pending|running|info)$|progress/, "blue"],
];

/** Status as a dot and plain text. The tone comes from the value unless given. */
export function StatusBadge({ value, tone }: { value: string; tone?: Tone; className?: string }) {
  const key = value.toLowerCase();
  const t = tone ?? tones.find(([re]) => re.test(key))?.[1] ?? "gray";
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px]">
      <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dots[t])} />
      <span className="first-letter:uppercase">{value}</span>
    </span>
  );
}
