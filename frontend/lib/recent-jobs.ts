const prefix = 'convlens-job:'
const day = 24 * 60 * 60 * 1000
const limit = 20
const memory = new Map<string, RecentJob>()

export interface RecentJob {
  id: string
  modelName: string
  modelId?: string
  createdAt: number
  finishedAt?: number
  expiresAt?: number
}

export function isJobId(value: string) {
  return /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value)
}

export function forgetJob(id: string) {
  memory.delete(id)
  try {
    localStorage.removeItem(prefix + id)
  } catch { /* Browser storage is optional. */ }
}

function storeJob(job: RecentJob) {
  try {
    localStorage.setItem(prefix + job.id, JSON.stringify(job))
    memory.delete(job.id)
  } catch {
    memory.set(job.id, job)
  }
}

export function readRecentJobs(): RecentJob[] {
  const jobs = new Map(memory)
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue
      const id = key.slice(prefix.length)
      try {
        const value = JSON.parse(localStorage.getItem(key) || 'null')
        if (!isJobId(id) || !value || typeof value.modelName !== 'string' ||
            !Number.isFinite(value.createdAt) || value.createdAt <= 0 || value.createdAt > 8640000000000000 ||
            (value.finishedAt != null && !Number.isFinite(value.finishedAt)) ||
            (value.expiresAt != null && !Number.isFinite(value.expiresAt))) {
          forgetJob(id)
          jobs.delete(id)
          continue
        }
        if (!memory.has(id)) jobs.set(id, { ...value, id })
      } catch {
        forgetJob(id)
        jobs.delete(id)
      }
    }
  } catch { /* Private browsing may block storage access. */ }

  const now = Date.now()
  const recent: RecentJob[] = []
  for (const job of [...jobs.values()].sort((a, b) => b.createdAt - a.createdAt)) {
    // Unvisited links have no observed completion time. Bound their lifetime separately.
    const expires = job.expiresAt ?? (job.finishedAt ? job.finishedAt + day : job.createdAt + 7 * day)
    if (expires > now && recent.length < limit) recent.push(job)
    else forgetJob(job.id)
  }
  return recent
}

export function rememberJob(id: string, modelName: string, modelId?: string) {
  if (!isJobId(id)) return
  storeJob({ id, modelName, modelId, createdAt: Date.now() })
  readRecentJobs()
}

export function markJobFinished(id: string, serverExpiry?: string | null) {
  const job = readRecentJobs().find(entry => entry.id === id)
  if (!job) return
  const expiresAt = serverExpiry ? Date.parse(serverExpiry) : NaN
  if (Number.isFinite(expiresAt)) {
    if (expiresAt <= Date.now()) forgetJob(id)
    else if (job.expiresAt !== expiresAt) storeJob({ ...job, expiresAt })
  } else if (!job.expiresAt && !job.finishedAt) {
    storeJob({ ...job, finishedAt: Date.now() })
  }
}
