/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Graphite dark neutral ramp (unslop tokens)
        surface: {
          deep: '#0f0f10',
          page: '#141415',
          card: '#19191b',
          raised: '#232325',
          hover: '#28282b',
        },
        line: {
          DEFAULT: 'rgba(237, 237, 237, 0.08)',
          strong: 'rgba(237, 237, 237, 0.14)',
        },
        fg: {
          primary: '#ededed',
          secondary: '#a1a1a6',
          muted: '#94949a',
        },
        accent: {
          DEFAULT: '#b2e62e',
          hover: '#c2f04a',
          soft: 'rgba(178, 230, 46, 0.10)',
          line: 'rgba(178, 230, 46, 0.28)',
        },
        positive: {
          DEFAULT: '#4cc38a',
          soft: 'rgba(76, 195, 138, 0.10)',
        },
        negative: {
          DEFAULT: '#f06064',
          soft: 'rgba(240, 96, 100, 0.12)',
        },
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['"Space Grotesk"', '"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'inset-top': 'inset 0 1px 0 rgba(255, 255, 255, 0.08)',
      },
      transitionTimingFunction: {
        ui: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
