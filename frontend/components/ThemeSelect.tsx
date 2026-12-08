'use client'

import { useEffect, useState } from 'react'

type Mode = 'system' | 'light' | 'dark'
const key = 'convlens-appearance'

function normalize(value?: string | null): Mode {
  return value === 'light' || value === 'dark' ? value : 'system'
}

function apply(mode: Mode) {
  if (mode === 'system') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.dataset.theme = mode
}

export default function ThemeSelect() {
  const [mode, setMode] = useState<Mode>('system')
  useEffect(() => {
    setMode(normalize(document.documentElement.dataset.theme))
    function sync(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return
      const next = normalize(event.newValue)
      apply(next)
      setMode(next)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function change(next: Mode) {
    apply(next)
    setMode(next)
    try {
      if (next === 'system') localStorage.removeItem(key)
      else localStorage.setItem(key, next)
    } catch { /* The selection still applies for this visit. */ }
  }

  return (
    <label className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 text-body">
      <svg className="hidden min-[360px]:block" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="8" cy="8" r="5.75" /><path d="M8 2.25a5.75 5.75 0 0 1 0 11.5Z" fill="currentColor" stroke="none" />
      </svg>
      <span className="sr-only">Appearance</span>
      <select value={mode} onChange={e => change(normalize(e.target.value))} className="min-h-10 cursor-pointer rounded bg-surface text-sm font-medium text-body">
        <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
      </select>
    </label>
  )
}
