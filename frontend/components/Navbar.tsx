'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import ThemeSelect from './ThemeSelect'

const navigation = [
  { label: 'Walkthrough', href: '/#features' },
  { label: 'Models', href: '/#get-started' },
  { label: 'Compare Models', href: '/models' },
  { label: 'Get Started', href: '/#get-started' },
  { label: 'How it works', href: '/#how-it-works' },
]

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    function dismiss(event: Event) {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <nav aria-label="Main navigation" className="sticky top-0 z-50 border-b border-line bg-surface/95 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-4 xl:px-8">
        <div className="flex h-16 items-center justify-between gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-4">
          {/* Logo */}
          <div className="w-fit flex-shrink-0">
            <Link
              href="/"
              className="flex items-center gap-2 hover:opacity-80 transition-opacity"
            >
              {/* Custom Logo SVG: Lens + Convolution Grid */}
              <svg
                width="32"
                height="32"
                viewBox="0 0 32 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="hidden h-6 w-6 flex-shrink-0 min-[360px]:block sm:h-8 sm:w-8"
              >
                {/* Outer lens ring */}
                <circle cx="16" cy="16" r="14" stroke="currentColor" strokeWidth="2" className="text-accent" fill="none" />
                {/* Inner lens circle */}
                <circle cx="16" cy="16" r="8" stroke="currentColor" strokeWidth="1.5" className="text-accent" fill="none" />
                {/* Convolution grid dots (3x3 pattern in center) */}
                <circle cx="12" cy="12" r="1.5" fill="currentColor" className="text-accent" />
                <circle cx="16" cy="12" r="1.5" fill="currentColor" className="text-accent" />
                <circle cx="20" cy="12" r="1.5" fill="currentColor" className="text-accent" />
                <circle cx="12" cy="16" r="1.5" fill="currentColor" className="text-accent" />
                <circle cx="16" cy="16" r="1.5" fill="currentColor" className="text-accent" />
                <circle cx="20" cy="16" r="1.5" fill="currentColor" className="text-accent" />
                <circle cx="12" cy="20" r="1.5" fill="currentColor" className="text-accent" />
                <circle cx="16" cy="20" r="1.5" fill="currentColor" className="text-accent" />
                <circle cx="20" cy="20" r="1.5" fill="currentColor" className="text-accent" />
              </svg>
              <span className="text-xl font-bold text-ink">convLens</span>
            </Link>
          </div>

          <div className="hidden items-center gap-4 whitespace-nowrap lg:flex lg:justify-self-center xl:gap-6">
            {navigation.map(link => (
              <Link key={link.label} href={link.href} className="py-2 text-sm font-medium text-body transition-colors hover:text-accent">
                {link.label}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 lg:justify-self-end">
            <Link href="/#get-started" className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-action px-3.5 text-sm font-semibold text-white hover:bg-action-hover">
              Try Demo <span aria-hidden="true" className="hidden sm:inline">→</span>
            </Link>
            <div ref={menu} className="relative border-l border-line pl-2 sm:pl-3">
              <button ref={trigger} type="button" aria-expanded={open} aria-controls="site-options"
                onClick={() => setOpen(!open)} className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1.5 text-sm font-medium text-body hover:bg-inset">
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4">
                  <path d="M3 6h14M3 10h14M3 14h9" strokeLinecap="round" />
                </svg>
                Menu
              </button>
              <div id="site-options" hidden={!open} className="absolute right-0 top-full mt-2 max-h-[calc(100dvh-5rem)] w-60 overflow-y-auto rounded-xl border border-line bg-surface p-2 text-sm shadow-lg">
                <div className="mb-1 border-b border-line pb-1 lg:hidden">
                  {navigation.map(link => (
                    <Link key={link.label} href={link.href} onClick={() => setOpen(false)} className="flex min-h-10 items-center rounded-md px-3 font-medium text-body hover:bg-inset">
                      {link.label}
                    </Link>
                  ))}
                </div>
                <Link href="/jobs" onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-md px-3 font-medium text-ink hover:bg-inset">Recent jobs</Link>
                <div className="mt-1 border-t border-line pt-1"><ThemeSelect /></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </nav>
  )
}
