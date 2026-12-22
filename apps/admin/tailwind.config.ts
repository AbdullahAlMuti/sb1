import sharedConfig from "../../tailwind.config";
import type { Config } from "tailwindcss";

const text = "hsl(var(--foreground) / <alpha-value>)";
const soft = "hsl(var(--muted-foreground) / <alpha-value>)";
const line = "hsl(var(--border) / <alpha-value>)";
const fill = "hsl(var(--muted) / <alpha-value>)";

export default {
  presets: [sharedConfig],
  content: [
    "./src/**/*.{ts,tsx}",
    "../../packages/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Slate follows the theme tokens, so every page written with it also works in dark mode.
        slate: { 50: fill, 100: fill, 200: line, 300: line, 400: soft, 500: soft, 600: soft, 700: text, 800: text, 900: text, 950: text },
      },
    },
  },
} satisfies Config;
