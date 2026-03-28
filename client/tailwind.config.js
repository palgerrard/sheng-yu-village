/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // 仙剑古风配色
        'pal-dark': '#1a1a2e',
        'pal-navy': '#16213e',
        'pal-blue': '#0f3460',
        'pal-red': '#e94560',
        'pal-gold': '#f0c040',
        'pal-cream': '#f5e6c8',
        'pal-green': '#4a7c59',
        'pal-gray': '#2c2c3e',
        'pal-text': '#e8e0d0',
        'pal-muted': '#8a8078',
      },
      fontFamily: {
        pixel: ['"Press Start 2P"', 'cursive'],
        cn: ['"Noto Sans SC"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
