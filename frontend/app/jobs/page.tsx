'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useEffect, useState } from 'react'
import { isJobId, readRecentJobs, RecentJob } from '@/lib/recent-jobs'

export default function RecentJobsPage() {
  const [jobs, setJobs] = useState<RecentJob[] | null>(null)
  const [jobId, setJobId] = useState('')
  const [invalid, setInvalid] = useState(false)
  const router = useRouter()

  useEffect(() => {
    function refresh() { setJobs(readRecentJobs()) }
    refresh()
    window.addEventListener('storage', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  function openJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const id = jobId.trim()
    if (!isJobId(id)) {
      setInvalid(true)
      return
    }
    router.push('/viewer/' + id.toLowerCase())
  }

  return (
    <main className="mx-auto min-h-[calc(100svh-4rem)] max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Recent analyses</h1>
      <p className="mt-3 text-body">Reopen an analysis started in this browser to see its progress or results.</p>
      <div className="mt-7 overflow-hidden rounded-xl border border-line bg-surface">
        {jobs === null ? <p className="p-5 text-muted" role="status">Loading recent analyses…</p>
          : jobs.length ? (
            <ul className="divide-y divide-line">
              {jobs.map(job => (
                <li key={job.id}>
                  <Link href={'/viewer/' + job.id} className="flex min-h-16 items-center justify-between gap-3 px-5 py-4 hover:bg-inset focus-visible:outline-offset-[-3px]">
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{job.modelName}</span>
                      <span className="mt-1 block text-sm text-muted">
                        <time dateTime={new Date(job.createdAt).toISOString()}>
                          {new Date(job.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                        </time>
                        {' · '}<span className="font-mono">{job.id.slice(0, 8)}</span>
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-accent">Open <span aria-hidden="true">→</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-6">
              <p className="font-semibold text-ink">No recent analyses in this browser.</p>
              <Link className="mt-3 inline-block font-semibold text-accent underline underline-offset-4" href="/#get-started">Analyze an image</Link>
            </div>
          )}
      </div>

      <form onSubmit={openJob} className="mt-10">
        <label htmlFor="job-id" className="block font-semibold text-ink">Job ID</label>
        <p id="job-id-hint" className="mt-1 text-sm text-muted">Use a saved job ID to reopen an analysis from another browser.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <input id="job-id" type="text" value={jobId} onChange={e => { setJobId(e.target.value); setInvalid(false) }}
            autoComplete="off" autoCapitalize="none" spellCheck={false}
            aria-invalid={invalid} aria-describedby={invalid ? 'job-id-error job-id-hint' : 'job-id-hint'}
            className="min-h-11 min-w-0 grow rounded-lg border border-outline bg-surface px-3 py-2 font-mono text-sm text-ink" />
          <button type="submit" className="min-h-11 rounded-lg bg-action px-4 py-2 text-sm font-semibold text-white hover:bg-action-hover">Open job</button>
        </div>
        {invalid && <p id="job-id-error" role="alert" className="mt-2 text-sm text-danger">Enter the full job ID, including the hyphens.</p>}
      </form>
    </main>
  )
}
