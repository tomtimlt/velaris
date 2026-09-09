/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    borderRadius: {
      none: '0',
      sm: '8px',
      DEFAULT: '10px',
      md: '12px',
      lg: '16px',
      xl: '22px',
      '2xl': '26px',
      '3xl': '30px',
      full: '9999px',
    },
    extend: {
      colors: {
        // RGB-channel tokens — values live in index.css so Monitor / Macro World
        // can restore the Bloomberg palette via .theme-bloomberg.
        'bg-app': 'rgb(var(--bg-app) / <alpha-value>)',
        'bg-panel': 'rgb(var(--bg-panel) / <alpha-value>)',
        'bg-panel-raised': 'rgb(var(--bg-panel-raised) / <alpha-value>)',
        'bg-input': 'rgb(var(--bg-input) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)',
        'border-strong': 'rgb(var(--border-strong) / <alpha-value>)',
        'text-primary': 'rgb(var(--text-primary) / <alpha-value>)',
        'text-secondary': 'rgb(var(--text-secondary) / <alpha-value>)',
        'text-muted': 'rgb(var(--text-muted) / <alpha-value>)',
        'text-disabled': 'rgb(var(--text-disabled) / <alpha-value>)',
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          hover: 'rgb(var(--accent-hover) / <alpha-value>)',
          dim: 'rgb(var(--accent) / 0.15)',
          solid: 'rgb(var(--accent-solid) / <alpha-value>)',
          'solid-hover': 'rgb(var(--accent-solid-hover) / <alpha-value>)',
        },
        up: {
          DEFAULT: 'rgb(var(--up) / <alpha-value>)',
          dim: 'rgb(var(--up) / 0.16)',
        },
        down: {
          DEFAULT: 'rgb(var(--down) / <alpha-value>)',
          dim: 'rgb(var(--down) / 0.16)',
        },
        warn: 'rgb(var(--warn) / <alpha-value>)',
        neutral: 'rgb(var(--text-secondary) / <alpha-value>)',
        critical: 'rgb(var(--down) / <alpha-value>)',
        high: '#FF8A1F',
        medium: '#C8A000',
        low: '#3DBE6A',
        info: '#3B82F6',
        'ccy-usd': 'rgb(var(--ccy-usd) / <alpha-value>)',
        'ccy-eur': 'rgb(var(--ccy-eur) / <alpha-value>)',
        'ccy-chf': 'rgb(var(--ccy-chf) / <alpha-value>)',
        'ccy-cad': 'rgb(var(--ccy-cad) / <alpha-value>)',
        'ccy-jpy': 'rgb(var(--ccy-jpy) / <alpha-value>)',
        'ccy-gbp': 'rgb(var(--ccy-gbp) / <alpha-value>)',
        'ccy-aud': 'rgb(var(--ccy-aud) / <alpha-value>)',
        'ccy-nzd': 'rgb(var(--ccy-nzd) / <alpha-value>)',
        input: 'rgb(var(--bg-input) / <alpha-value>)',
        ring: 'rgb(var(--accent) / <alpha-value>)',
        background: 'rgb(var(--bg-app) / <alpha-value>)',
        foreground: 'rgb(var(--text-primary) / <alpha-value>)',
        primary: {
          DEFAULT: 'rgb(var(--accent-solid) / <alpha-value>)',
          foreground: '#FFFFFF',
        },
        secondary: {
          DEFAULT: 'rgb(var(--bg-input) / <alpha-value>)',
          foreground: 'rgb(var(--text-primary) / <alpha-value>)',
        },
        destructive: {
          DEFAULT: 'rgb(var(--down) / <alpha-value>)',
          foreground: '#FFFFFF',
        },
        muted: {
          DEFAULT: 'rgb(var(--bg-panel-raised) / <alpha-value>)',
          foreground: 'rgb(var(--text-secondary) / <alpha-value>)',
        },
        popover: {
          DEFAULT: 'rgb(var(--bg-panel-raised) / <alpha-value>)',
          foreground: 'rgb(var(--text-primary) / <alpha-value>)',
        },
        card: {
          DEFAULT: 'rgb(var(--bg-panel) / <alpha-value>)',
          foreground: 'rgb(var(--text-primary) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Sora', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        'panel-title': ['13px', { lineHeight: '18px', fontWeight: '600', letterSpacing: '-0.01em' }],
        'section-label': ['11px', { lineHeight: '14px', fontWeight: '600', letterSpacing: '0.04em' }],
        body: ['13px', { lineHeight: '20px', fontWeight: '400' }],
        'body-strong': ['13px', { lineHeight: '20px', fontWeight: '600' }],
        'value-lg': ['28px', { lineHeight: '34px', fontWeight: '600' }],
        'value-md': ['16px', { lineHeight: '20px', fontWeight: '600' }],
        'value-sm': ['13px', { lineHeight: '18px', fontWeight: '500' }],
        'label-sm': ['12px', { lineHeight: '16px', fontWeight: '500' }],
        'mono-sm': ['11px', { lineHeight: '14px', fontWeight: '500' }],
        nav: ['13px', { lineHeight: '18px', fontWeight: '500' }],
      },
      boxShadow: {
        card: '0 8px 32px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
        pop: '0 12px 40px rgba(0, 0, 0, 0.65)',
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
        'caret-blink': {
          '0%,70%,100%': { opacity: '1' },
          '20%,50%': { opacity: '0' },
        },
        'ticker-scroll': {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(-50%)' },
        },
        'pulse-dot': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.35' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'caret-blink': 'caret-blink 1.25s ease-out infinite',
        'pulse-dot': 'pulse-dot 1.2s ease-in-out infinite',
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}
