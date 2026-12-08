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
    <label className="flex items-center justify-between gap-3 py-1 pl-3 pr-2 text-body">
      <span className="font-medium">Appearance</span>
      <select value={mode} onChange={e => change(normalize(e.target.value))} className="min-h-10 cursor-pointer rounded-md border border-line bg-canvas px-2 text-sm font-medium text-body">
        <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
      </select>
    </label>
  )
}
