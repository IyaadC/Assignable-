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
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        brand: {
          50: '#f0fff1',
          100: '#dcffe0',
          200: '#b8ffc0',
          300: '#7eff8d',
          400: '#39ff14',
          500: '#1ee600',
          600: '#13b800',
          700: '#108f00',
          800: '#117008',
          900: '#0f5c0a',
        },
      },
      boxShadow: {
        soft: '0 1px 3px 0 rgb(15 23 42 / 0.06), 0 1px 2px -1px rgb(15 23 42 / 0.06)',
        card: '0 4px 16px -4px rgb(15 23 42 / 0.08), 0 1px 3px 0 rgb(15 23 42 / 0.04)',
      },
    },
  },
  plugins: [],
};
