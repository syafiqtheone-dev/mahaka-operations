/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Midnight Enterprise core surfaces
        base: {
          DEFAULT: '#0B1120',
          soft: '#111B2E',
        },
        surface: {
          DEFAULT: '#162338',
          raised: '#1D2B40',
        },
        line: {
          DEFAULT: '#26364D',
          soft: '#1E2C42',
        },
        accent: {
          DEFAULT: '#14B8A6', // teal / emerald
          soft: '#2DD4BF',
          sky: '#38BDF8',
        },
        ink: {
          DEFAULT: '#F1F5F9',
          muted: '#94A3B8',
          faint: '#64748B',
        },
        // Status colors
        success: { DEFAULT: '#10B981', soft: 'rgba(16,185,129,0.12)' },
        warning: { DEFAULT: '#F59E0B', soft: 'rgba(245,158,11,0.12)' },
        danger: { DEFAULT: '#F43F5E', soft: 'rgba(244,63,94,0.12)' },
        info: { DEFAULT: '#38BDF8', soft: 'rgba(56,189,248,0.12)' },
        violet: { DEFAULT: '#8B5CF6', soft: 'rgba(139,92,246,0.12)' },
      },
      fontFamily: {
        sans: ['Inter Variable', 'Inter', 'system-ui', 'sans-serif'],
        display: ['Manrope Variable', 'Manrope', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xl: '14px',
        '2xl': '18px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(0,0,0,0.25), 0 8px 24px -12px rgba(0,0,0,0.45)',
        pop: '0 12px 40px -8px rgba(0,0,0,0.55)',
        glow: '0 0 0 1px rgba(20,184,166,0.35), 0 8px 30px -8px rgba(20,184,166,0.25)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-right': {
          from: { transform: 'translateX(100%)' },
          to: { transform: 'translateX(0)' },
        },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-in': 'fade-in 0.2s ease-out',
        'slide-up': 'slide-up 0.25s ease-out',
        'slide-in-right': 'slide-in-right 0.28s cubic-bezier(0.22,1,0.36,1)',
      },
    },
  },
  plugins: [],
}