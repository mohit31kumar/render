/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: { DEFAULT: 'rgb(var(--bg) / <alpha-value>)', secondary: 'rgb(var(--bg-secondary) / <alpha-value>)' },
        surface: { DEFAULT: 'rgb(var(--surface) / <alpha-value>)', elevated: 'rgb(var(--surface-elevated) / <alpha-value>)', hover: 'rgb(var(--surface-hover) / <alpha-value>)' },
        border: { DEFAULT: 'rgb(var(--border) / <alpha-value>)', hover: 'rgb(var(--border-hover) / <alpha-value>)' },
        text: {
          primary: 'rgb(var(--text-primary) / <alpha-value>)', secondary: 'rgb(var(--text-secondary) / <alpha-value>)',
          muted: 'rgb(var(--text-muted) / <alpha-value>)', disabled: 'rgb(var(--text-disabled) / <alpha-value>)',
        },
        primary: { DEFAULT: 'rgb(var(--primary) / <alpha-value>)', hover: 'rgb(var(--primary-hover) / <alpha-value>)', soft: 'rgb(var(--primary-soft) / <alpha-value>)', glow: 'rgb(var(--primary) / 0.18)' },
        'on-primary': 'rgb(var(--on-primary) / <alpha-value>)',
        'on-danger': 'rgb(var(--on-danger) / <alpha-value>)',
        success: { DEFAULT: 'rgb(var(--success) / <alpha-value>)', soft: 'rgb(var(--success) / 0.10)', glow: 'rgb(var(--success) / 0.20)' },
        warning: { DEFAULT: 'rgb(var(--warning) / <alpha-value>)', soft: 'rgb(var(--warning) / 0.10)', glow: 'rgb(var(--warning) / 0.20)' },
        danger: { DEFAULT: 'rgb(var(--danger) / <alpha-value>)', soft: 'rgb(var(--danger) / 0.10)', glow: 'rgb(var(--danger) / 0.20)' },
        info: { DEFAULT: 'rgb(var(--info) / <alpha-value>)', soft: 'rgb(var(--info) / 0.10)', glow: 'rgb(var(--info) / 0.20)' },
      },
      // Preserve the original brand/status swatches, but use accessible tones for text.
      textColor: {
        'text-muted': 'rgb(var(--text-muted-foreground) / <alpha-value>)',
        'text-disabled': 'rgb(var(--text-disabled-foreground) / <alpha-value>)',
        success: 'rgb(var(--success-foreground) / <alpha-value>)',
        warning: 'rgb(var(--warning-foreground) / <alpha-value>)',
        danger: 'rgb(var(--danger-foreground) / <alpha-value>)',
        info: 'rgb(var(--info-foreground) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Fira Code"', '"Cascadia Code"', 'monospace'],
      },
      fontSize: {
        // Type scale
        page: ['28px', { lineHeight: '36px', fontWeight: '600' }],
        section: ['20px', { lineHeight: '28px', fontWeight: '600' }],
        card: ['14px', { lineHeight: '20px', fontWeight: '600' }],
        body: ['14px', { lineHeight: '20px', fontWeight: '400' }],
        secondary: ['13px', { lineHeight: '18px', fontWeight: '400' }],
        metadata: ['12px', { lineHeight: '16px', fontWeight: '400' }],
        label: ['11px', { lineHeight: '14px', fontWeight: '500' }],
      },
      spacing: {
        // Spacing scale
        'space-1': '4px',
        'space-2': '8px',
        'space-3': '12px',
        'space-4': '16px',
        'space-5': '20px',
        'space-6': '24px',
        'space-8': '32px',
        'space-10': '40px',
        'space-12': '48px',
      },
      borderRadius: {
        // Radius scale
        'radius-sm': '6px',
        'radius-md': '8px',
        'radius-lg': '10px',
        'radius-xl': '12px',
        'radius-pill': '9999px',
      },
      boxShadow: {
        // Shadow scale - softer for light theme
        'shadow-sm': '0 1px 2px 0 rgba(0, 0, 0, 0.06)',
        'shadow-md': '0 4px 6px -1px rgba(0, 0, 0, 0.08)',
        'shadow-lg': '0 10px 15px -3px rgba(0, 0, 0, 0.08)',
        'shadow-glow': '0 0 14px rgb(var(--primary) / 0.12)',
        'shadow-glow-success': '0 0 14px rgb(var(--success) / 0.12)',
        'shadow-glow-danger': '0 0 14px rgb(var(--danger) / 0.12)',
      },
      transitionDuration: {
        'fast': '150ms',
        'normal': '200ms',
      },
      transitionTimingFunction: {
        'ease': 'ease',
      },
    },
  },
  plugins: [],
}
