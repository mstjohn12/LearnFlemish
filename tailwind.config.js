/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        leie: { 50: '#e8f7f6', 100: '#c5ecea', 300: '#5fcdc6', 500: '#14a39a', 600: '#0e8880', 700: '#0b6e68', 900: '#073f3c' },
        zon: { 100: '#fff4cc', 300: '#ffd95a', 400: '#ffcb2b', 500: '#f5b400', 700: '#a87800' },
        koraal: { 100: '#ffe1dc', 400: '#ff7a66', 500: '#f25a44', 700: '#b8341f' },
        pruim: { 100: '#efe4ff', 400: '#a77bf3', 500: '#8b5cf6', 700: '#5b34b5' },
        ink: { 300: '#a6b0b5', 500: '#5f6b70', 700: '#33403f', 900: '#1b2524' },
      },
      fontFamily: { display: ['Nunito', 'ui-rounded', 'system-ui', 'sans-serif'] },
      boxShadow: { chunky: '0 4px 0 0 rgba(0,0,0,0.18)', 'chunky-sm': '0 2px 0 0 rgba(0,0,0,0.18)' },
      keyframes: {
        pop: { '0%': { transform: 'scale(.6)', opacity: 0 }, '70%': { transform: 'scale(1.08)' }, '100%': { transform: 'scale(1)', opacity: 1 } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-6px)' } },
        shake: { '0%,100%': { transform: 'translateX(0)' }, '25%': { transform: 'translateX(-6px)' }, '75%': { transform: 'translateX(6px)' } },
        slideup: { '0%': { transform: 'translateY(100%)' }, '100%': { transform: 'translateY(0)' } },
        fall: { '0%': { transform: 'translateY(-10vh) rotate(0)' }, '100%': { transform: 'translateY(110vh) rotate(720deg)' } },
        pulsering: { '0%': { boxShadow: '0 0 0 0 rgba(242,90,68,.55)' }, '100%': { boxShadow: '0 0 0 22px rgba(242,90,68,0)' } },
      },
      animation: {
        pop: 'pop .35s ease-out both', float: 'float 3s ease-in-out infinite', shake: 'shake .3s ease-in-out 2',
        slideup: 'slideup .25s ease-out both', fall: 'fall 2.6s linear forwards', pulsering: 'pulsering 1.2s ease-out infinite',
      },
    },
  },
  plugins: [],
};
