import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        sd: {
          bg: "#0B1220",
          card: "#141E2F",
          cardHover: "#1A2742",
          border: "rgba(255,255,255,0.08)",
          muted: "#9AA4B2",
          green: "#10B981",
          greenHover: "#0FA66E",
          gold: "#F59E0B",
          navy: "#0F1D33",
        },
      },
      borderRadius: { xl: "16px", "2xl": "20px" },
      boxShadow: { card: "0 8px 30px rgba(0,0,0,0.35)" },
    },
  },
  plugins: [],
};
export default config;
