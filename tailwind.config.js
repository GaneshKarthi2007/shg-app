/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#0F6B4F',
          dark: '#0B523C',
          light: '#E6F4EF',
          border: '#B8DDD0',
        },
        surface: {
          bg: '#F6F4EE',
          card: '#FFFFFF',
          border: '#E2DDD2',
          muted: '#ECE8DF',
        },
        ink: {
          primary: '#17211D',
          secondary: '#4A5952',
          muted: '#526059',
        },
        status: {
          success: '#0F6B4F',
          successBg: '#E6F4EF',
          warn: '#92400E',
          warnBg: '#FEF3C7',
          danger: '#B42318',
          dangerBg: '#FEE4E2',
        },
      },
      fontFamily: {
        sans: ['"Noto Sans Tamil"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(23, 33, 29, 0.04), 0 1px 3px rgba(23, 33, 29, 0.03)',
        nav: '0 -2px 10px rgba(23, 33, 29, 0.06)',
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

