/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter Variable', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        // PlaceIQ design tokens
        navy: { DEFAULT: '#17243A', 700: '#1E2E48', 600: '#273A58' },
        canvas: 'rgb(var(--c-canvas) / <alpha-value>)',
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        line: 'rgb(var(--c-line) / <alpha-value>)',
        brand: { DEFAULT: '#2563EB', hover: '#1D4ED8', soft: 'rgb(var(--c-brand-soft) / <alpha-value>)' },
        success: { DEFAULT: 'rgb(var(--c-success) / <alpha-value>)', soft: 'rgb(var(--c-success-soft) / <alpha-value>)' },
        warning: { DEFAULT: 'rgb(var(--c-warning) / <alpha-value>)', soft: 'rgb(var(--c-warning-soft) / <alpha-value>)' },
        danger: { DEFAULT: 'rgb(var(--c-danger) / <alpha-value>)', soft: 'rgb(var(--c-danger-soft) / <alpha-value>)' },
      },
      boxShadow: {
        // Shadows tinted with the page's own navy, never flat grey
        card: '0 1px 2px rgba(15, 23, 42, 0.05)',
        pop: '0 16px 40px -12px rgba(15, 23, 42, 0.28)',
        // Coloured buttons cast a shadow in their own colour
        brand: '0 1px 2px rgba(37, 99, 235, 0.30), 0 6px 16px -6px rgba(37, 99, 235, 0.55)',
      },
      fontSize: {
        // Smallest text in the app: 12px (nothing thinner or smaller is readable on phones)
        '2xs': ['0.75rem', { lineHeight: '1rem' }],
      },
    },
  },
  plugins: [],
}
