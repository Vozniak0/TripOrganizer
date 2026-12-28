/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Sleek Wypad palette (cool night graphite + restrained electric lime)
        surface: {
          deep: '#0b0d0e',
          page: '#0f1112',
          card: '#171a1c',
          raised: '#1f2326',
          hover: '#262b2f',
        },
        line: {
          DEFAULT: '#2c3236',
          strong: '#3a4247',
        },
        fg: {
          primary: '#e8ecea',
          secondary: '#c2c9c6',
          muted: '#98a29e',
        },
        accent: {
          DEFAULT: '#c6f432',
          hover: '#d4f762',
          soft: 'rgba(198, 244, 50, 0.11)',
          line: 'rgba(198, 244, 50, 0.30)',
        },
        positive: {
          DEFAULT: '#5fa77f',
          soft: 'rgba(95, 167, 127, 0.12)',
        },
        negative: {
          DEFAULT: '#d9786c',
          soft: 'rgba(217, 120, 108, 0.12)',
        },
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['"Space Grotesk"', '"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'inset-top': 'inset 0 1px 0 rgba(232, 236, 234, 0.08)',
      },
      transitionTimingFunction: {
        ui: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
