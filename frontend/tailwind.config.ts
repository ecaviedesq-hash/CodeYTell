import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#07080b",
        panel: "#101318",
        card: "#151a21",
        lime: "#c6f135",
        mist: "#9aa394",
        ice: "#7ee7ff",
        live: "#ff4d6a",
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
      },
      boxShadow: {
        card: "0 18px 50px rgba(0,0,0,0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
