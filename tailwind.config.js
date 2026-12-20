/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: 'rgb(var(--brand) / <alpha-value>)',
          dark: 'rgb(var(--brand-dark) / <alpha-value>)',
          light: 'rgb(var(--brand-light) / <alpha-value>)',
          border: 'rgb(var(--brand-border) / <alpha-value>)',
        },
        surface: {
          bg: 'rgb(var(--surface-bg) / <alpha-value>)',
          card: 'rgb(var(--surface-card) / <alpha-value>)',
          border: 'rgb(var(--surface-border) / <alpha-value>)',
          muted: 'rgb(var(--surface-muted) / <alpha-value>)',
        },
        ink: {
          primary: 'rgb(var(--ink-primary) / <alpha-value>)',
          secondary: 'rgb(var(--ink-secondary) / <alpha-value>)',
          muted: 'rgb(var(--ink-muted) / <alpha-value>)',
        },
        status: {
          success: 'rgb(var(--status-success) / <alpha-value>)',
          successBg: 'rgb(var(--status-success-bg) / <alpha-value>)',
          warn: 'rgb(var(--status-warn) / <alpha-value>)',
          warnBg: 'rgb(var(--status-warn-bg) / <alpha-value>)',
          danger: 'rgb(var(--status-danger) / <alpha-value>)',
          dangerBg: 'rgb(var(--status-danger-bg) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['"Noto Sans Tamil"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(0, 0, 0, 0.05), 0 1px 3px rgba(0, 0, 0, 0.04)',
        nav: '0 -2px 10px rgba(0, 0, 0, 0.08)',
      },
      minHeight: {
        touch: '44px',
      },
      minWidth: {
        touch: '44px',
      },
    },
  },
  plugins: [],
};
