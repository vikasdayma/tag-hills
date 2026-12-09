/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  prefix: "",
  theme: {
    container: { center: true, padding: "2rem", screens: { "2xl": "1400px" } },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
        popover: { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },

        // ---- Landing page colours ----
        brand: { DEFAULT: "#3B5BFF", hover: "#2448EF" },
        yellow: { DEFAULT: "#FFD84D" },
        pink: { DEFAULT: "#FF7AB6" },
        subtle: "#6B6B76",
        ink: "#14141A",
        line: "#E7E5E0",
        warm: "#FAFAF8",
        before: "#F1F0EC",
        "tint-blue": "#EEF1FF",
        "tint-yellow": "#FFF6D6",
        "tint-pink": "#FFE8F2",
        "tint-blue-text": "#002ECA",
        "tint-pink-text": "#861653",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: { display: ["var(--font-display)", "sans-serif"] },
      keyframes: {
        spin360: { to: { transform: "rotate(360deg)" } },
        blink: { "0%,49%": { opacity: "1" }, "50%,100%": { opacity: "0" } },
      },
      animation: {
        "spin-slow": "spin360 20s linear infinite",
        blink: "blink 1.05s steps(1,end) infinite",
      },
    },
  },
  plugins: [],
}