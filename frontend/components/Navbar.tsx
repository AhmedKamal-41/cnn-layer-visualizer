import Link from 'next/link'

import ThemeSelect from './ThemeSelect'

export default function Navbar() {
  return (
    <nav className="sticky top-0 z-50 backdrop-blur-md bg-surface/95 border-b border-line">
      <div className="max-w-7xl mx-auto px-2 min-[360px]:px-4 sm:px-6 lg:px-4 xl:px-8">
        <div className="flex h-16 items-center justify-between lg:grid lg:grid-cols-[auto_1fr_auto] lg:gap-3 xl:gap-4 xl:grid-cols-[1fr_auto_1fr]">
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
                className="hidden h-6 w-6 flex-shrink-0 min-[380px]:block sm:h-8 sm:w-8"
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

          {/* Desktop Navigation */}
          <div className="hidden items-center justify-self-center gap-3 whitespace-nowrap lg:flex xl:gap-6">
            <Link href="/#features"
              className="text-sm font-medium text-body hover:text-accent transition-colors"
            >
              Walkthrough
            </Link>
            <Link href="/#get-started"
              className="text-sm font-medium text-body hover:text-accent transition-colors"
            >
              Models
            </Link>
            <Link
              href="/models"
              className="text-sm font-medium text-body hover:text-accent transition-colors"
            >
              Compare Models
            </Link>
            <Link href="/#get-started"
              className="text-sm font-medium text-body hover:text-accent transition-colors"
            >
              Get Started
            </Link>
            <Link href="/#how-it-works"
              className="text-sm font-medium text-body hover:text-accent transition-colors"
            >
              How it works
            </Link>
          </div>

          <div className="flex items-center gap-1.5 justify-self-end sm:gap-2">
            <a
              href="https://github.com/AhmedKamal-41/cnn-layer-visualizer"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-2 rounded-lg border border-line bg-surface lg:inline-flex px-3 py-1.5 text-sm font-medium text-body transition-colors hover:bg-canvas"
              aria-label="View source on GitHub"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.34-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.4-5.27 5.68.41.36.78 1.07.78 2.16 0 1.56-.01 2.81-.01 3.19 0 .31.21.68.8.56C20.71 21.39 24 17.08 24 12 24 5.65 18.85.5 12 .5z" />
              </svg>
              GitHub
            </a>
            <Link href="/jobs" aria-label="Jobs, recent analyses" className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-semibold text-body hover:bg-inset hover:text-ink">Jobs</Link>
            <ThemeSelect />
            <Link
              href="/#get-started"
              aria-label="Try Demo"
              title="Try Demo"
              className="inline-flex min-h-10 min-w-9 items-center justify-center whitespace-nowrap px-2 py-2 min-[420px]:px-4 bg-action text-white text-sm font-medium rounded-lg hover:bg-action-hover transition-all duration-200"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 min-[420px]:hidden">
                <path d="M7 4v16l13-8z" />
              </svg>
              <span className="hidden min-[420px]:inline">Try Demo</span>
            </Link>
          </div>
        </div>
      </div>
    </nav>
  )
}
