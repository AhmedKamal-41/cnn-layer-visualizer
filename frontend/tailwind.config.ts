import type { Config } from 'tailwindcss'
import plugin from 'tailwindcss/plugin'

// Each role has a light and a dark value. Store RGB channels to support Tailwind opacity modifiers.
const palette = {
  canvas: ['#f4f6fa', '#101722'],
  surface: ['#ffffff', '#182231'],
  inset: ['#eaf0f6', '#223044'],
  track: ['#d4dfeb', '#34455b'],
  line: ['#d0dae6', '#39485d'],
  outline: ['#718199', '#8294ac'],
  ink: ['#192738', '#edf3fb'],
  body: ['#34465c', '#ced9e7'],
  muted: ['#52647a', '#abbcd1'],
  accent: ['#4438a6', '#bcb5ff'],
  action: ['#4e42ae', '#5447b5'],
  'action-hover': ['#393082', '#443990'],
  tint: ['#eeedfc', '#282841'],
  'accent-line': ['#aaa3df', '#7974aa'],
  analysis: ['#1c6766', '#85cec4'],
  'analysis-tint': ['#e0f1ee', '#193739'],
  copper: ['#8e482e', '#efb497'],
  'copper-tint': ['#f9e9df', '#3d2c29'],
  warn: ['#79460a', '#f6ca86'],
  'warn-bg': ['#fff4de', '#362b1e'],
  danger: ['#a02e3b', '#ffb6c0'],
  'danger-bg': ['#fff0f2', '#38252d'],
  positive: ['#12634c', '#9de1c6'],
  'positive-bg': ['#e6f5ee', '#17352d'],
}

function variables(index: number) {
  return Object.fromEntries(Object.entries(palette).map(([name, pair]) => {
    const hex = pair[index].slice(1)
    const rgb = [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16))
    return ['--cv-' + name, rgb.join(' ')]
  }))
}

const config: Config = {
  content: ['./pages/**/*.{js,ts,jsx,tsx,mdx}', './components/**/*.{js,ts,jsx,tsx,mdx}', './app/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: Object.fromEntries(Object.keys(palette).map(name => [name, 'rgb(var(--cv-' + name + ') / <alpha-value>)'])),
    },
  },
  plugins: [plugin(({ addBase }) => {
    const dark = { ...variables(1), colorScheme: 'dark' }
    addBase({
      ':root': { ...variables(0), colorScheme: 'light' },
      '@media (prefers-color-scheme: dark)': { ':root:not([data-theme])': dark },
      ':root[data-theme="dark"]': dark,
    })
  })],
}
export default config
