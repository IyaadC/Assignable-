/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './popup.html',
    './sidepanel.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'SF Pro Text',
          'Segoe UI Variable Text',
          'Segoe UI',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'sans-serif',
        ],
        mono: [
          'SF Mono',
          'Cascadia Mono',
          'JetBrains Mono',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        brand: {
          50: '#f1f8f4',
          100: '#dcefe3',
          200: '#b9dec8',
          300: '#88c5a3',
          400: '#52a875',
          500: '#2d8a55',
          600: '#166534',
          700: '#14532d',
          800: '#124226',
          900: '#0e341e',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(31, 27, 22, 0.05)',
        card: '0 4px 14px -2px rgba(31, 27, 22, 0.07), 0 1px 2px rgba(31, 27, 22, 0.04)',
      },
      transitionTimingFunction: {
        craft: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
