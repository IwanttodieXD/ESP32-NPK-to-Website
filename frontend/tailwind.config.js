/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          DEFAULT: '#315C45',
          dark: '#254736',
          light: '#3E6D53',
        },
        sage: '#829B82',
        offwhite: '#F7F8F5',
        charcoal: '#252A27',
        muted: '#737A74',
        line: '#E4E8E3',
        warning: '#C27A3E',
        danger: '#B05252',
      },
      borderRadius: {
        card: '6px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(37, 42, 39, 0.05)',
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
