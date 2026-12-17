/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        arena: {
          bg: '#050811',
          surface: '#0A1020',
          card: '#0F172A',
          border: '#1E293B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Barlow Condensed"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        stadium: '0 20px 50px -20px rgba(0, 0, 0, 0.85)',
        spotlight: '0 0 40px -12px rgba(245, 158, 11, 0.25)',
      },
    },
  },
  plugins: [],
};
