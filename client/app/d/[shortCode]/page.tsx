'use client'

import { useParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import {
  Download,
  Copy,
  Check,
  AlertCircle,
  Clock,
  Lock,
  Link2,
  ArrowLeft,
  PackageOpen,
} from 'lucide-react'
import { getShareInfo, downloadFileFromShare, type ShareFileInfo } from '../../../services/downloadService'
import { formatSize, formatRemaining, formatDate, FileTypeIcon } from '../../../lib/utils'

interface ShareData {
  shortCode: string
  downloadCount: number
  expiresAt: string
  totalSize: number
  fileCount: number
  files: ShareFileInfo[]
}

export default function DownloadPage() {
  const params = useParams()
  const router = useRouter()
  const shortCode = params.shortCode as string
  const [shareData, setShareData] = useState<ShareData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState<Record<string, number>>({})
  const [password, setPassword] = useState('')
  const [accessPassword, setAccessPassword] = useState('')
  const [isPasswordProtected, setIsPasswordProtected] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [passwordAttempts, setPasswordAttempts] = useState(0)
  const [, forceTick] = useState(0)

  // Tick every second so the remaining-time label stays live
  useEffect(() => {
    const id = setInterval(() => forceTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const fetchShare = async () => {
    const submittedPassword = password.trim()

    try {
      setIsLoading(true)
      setPasswordError('')
      const data = await getShareInfo(shortCode, submittedPassword)
      setAccessPassword(submittedPassword)
      setPassword('')
      setShareData(data)
      setError(null)
      setIsPasswordProtected(false)
      setPasswordAttempts(0)
    } catch (err: any) {
      if (err.response?.status === 401) {
        setIsPasswordProtected(true)
        setShareData(null)
        setError(null)

        if (!submittedPassword) {
          setPasswordError('')
          return
        }

        const nextAttempts = passwordAttempts + 1
        setPasswordAttempts(nextAttempts)

        if (nextAttempts >= 3) {
          toast.error('Wrong password. Returning to home.')
          router.push('/')
          return
        }

        const attemptsLeft = 3 - nextAttempts
        const msg = `Wrong password. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left.`
        setPasswordError(msg)
        toast.error(msg)
        return
      }

      setIsPasswordProtected(false)
      setError(err.response?.data?.error || 'Share not found or has expired')
      setShareData(null)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (shortCode) {
      setPassword('')
      setAccessPassword('')
      setPasswordError('')
      setPasswordAttempts(0)
      setIsPasswordProtected(false)
      fetchShare()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shortCode])

  const handleDownloadFile = async (file: ShareFileInfo) => {
    if (downloadProgress[file.id] !== undefined) return
    setDownloadProgress((p) => ({ ...p, [file.id]: 0 }))
    try {
      await downloadFileFromShare(shortCode, file.id, file.originalName, accessPassword, (percent) => {
        setDownloadProgress((p) => ({ ...p, [file.id]: percent }))
      })
      toast.success(`Downloaded ${file.originalName}`)
    } catch {
      toast.error('Failed to download file')
    } finally {
      setDownloadProgress((p) => {
        const next = { ...p }
        delete next[file.id]
        return next
      })
    }
  }

  const handleDownloadAll = async () => {
    if (!shareData?.files) return
    for (const file of shareData.files) {
      await handleDownloadFile(file)
    }
  }

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    toast.success('Link copied')
    setTimeout(() => setCopied(false), 2000)
  }

  const isDownloading = Object.keys(downloadProgress).length > 0
  const remaining = shareData ? formatRemaining(shareData.expiresAt) : null

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="border-b border-white/5">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <a href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.4)]">
              <Link2 className="h-4.5 w-4.5 text-white" strokeWidth={2.5} />
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-white">UrlShare</span>
          </a>
          <a href="/" className="flex items-center gap-1.5 text-sm font-medium text-zinc-400 transition-colors hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            New share
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {/* Loading */}
        {isLoading && !isPasswordProtected && (
          <div className="card flex flex-col items-center gap-4 p-14 text-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
            <p className="text-sm text-zinc-400">Loading share…</p>
          </div>
        )}

        {/* Error */}
        {error && !isLoading && !isPasswordProtected && (
          <div className="card p-8 text-center sm:p-12">
            <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10">
              <AlertCircle className="h-6 w-6 text-red-400" />
            </span>
            <h1 className="text-xl font-semibold text-white">This share isn&apos;t available</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">{error}</p>
            <a href="/" className="btn-primary mt-6">
              <ArrowLeft className="h-4 w-4" />
              Back to home
            </a>
          </div>
        )}

        {/* Password gate */}
        {isPasswordProtected && !shareData && (
          <div className="card p-8 text-center sm:p-10">
            <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10">
              <Lock className="h-6 w-6 text-indigo-400" />
            </span>
            <h1 className="text-xl font-semibold text-white">Password required</h1>
            <p className="mt-2 text-sm text-zinc-400">This share is protected. Enter the password to continue.</p>
            <div className="mx-auto mt-6 flex max-w-sm flex-col gap-2 sm:flex-row">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchShare()}
                placeholder="Enter password"
                className="input flex-1"
                autoFocus
              />
              <button onClick={fetchShare} disabled={!password.trim() || isLoading} className="btn-primary shrink-0">
                {isLoading ? 'Unlocking…' : 'Unlock'}
              </button>
            </div>
            {passwordError && <p className="mt-3 text-sm text-red-400">{passwordError}</p>}
          </div>
        )}

        {/* Share content */}
        {shareData && !error && (
          <div className="space-y-4">
            {/* Summary */}
            <div className="card p-6 sm:p-8">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10">
                    <PackageOpen className="h-6 w-6 text-indigo-400" />
                  </span>
                  <div>
                    <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                      {shareData.fileCount} file{shareData.fileCount > 1 ? 's' : ''} shared with you
                    </h1>
                    <p className="mt-1 text-sm text-zinc-400">
                      {formatSize(shareData.totalSize)} total &middot; {shareData.downloadCount} downloads
                    </p>
                  </div>
                </div>
                {remaining && (
                  <span
                    className={`flex w-fit shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium ${
                      remaining === 'Expired'
                        ? 'border-red-500/30 bg-red-500/10 text-red-400'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    {remaining === 'Expired' ? 'Expired' : `Expires in ${remaining}`}
                  </span>
                )}
              </div>

              <button
                onClick={shareData.fileCount === 1 ? () => handleDownloadFile(shareData.files[0]) : handleDownloadAll}
                disabled={isDownloading || remaining === 'Expired'}
                className="btn-success mt-6 w-full py-4! text-base"
              >
                <Download className="h-5 w-5" />
                {isDownloading
                  ? 'Downloading…'
                  : shareData.fileCount === 1
                    ? 'Download file'
                    : `Download all ${shareData.fileCount} files`}
              </button>
            </div>

            {/* Files */}
            <div className="card p-4 sm:p-5">
              <div className="nice-scroll max-h-96 space-y-1.5 overflow-y-auto">
                {shareData.files.map((file) => {
                  const progress = downloadProgress[file.id]
                  const busy = progress !== undefined
                  return (
                    <div
                      key={file.id}
                      className="flex items-center gap-3 rounded-lg border border-white/5 bg-white/[0.03] px-3 py-3"
                    >
                      <FileTypeIcon name={file.originalName} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-zinc-100">{file.originalName}</p>
                        {busy ? (
                          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-indigo-500 transition-all duration-200"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        ) : (
                          <p className="text-xs text-zinc-500">{formatSize(file.fileSize)}</p>
                        )}
                      </div>
                      <button
                        onClick={() => handleDownloadFile(file)}
                        disabled={busy || remaining === 'Expired'}
                        className="btn-secondary shrink-0 rounded-lg! px-3.5! py-2! text-xs!"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {busy ? `${progress}%` : 'Download'}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Copy link + details */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="card p-5">
                <label className="label mb-2">Share this link</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={typeof window !== 'undefined' ? window.location.href : ''}
                    readOnly
                    onFocus={(e) => e.target.select()}
                    className="input flex-1 font-mono! text-[12px]!"
                  />
                  <button onClick={handleCopyLink} className={copied ? 'btn-success shrink-0 px-3.5!' : 'btn-secondary shrink-0 px-3.5!'} aria-label="Copy link">
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="card p-5">
                <label className="label mb-2">Details</label>
                <dl className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Share code</dt>
                    <dd className="font-mono text-zinc-200">{shortCode}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Total size</dt>
                    <dd className="text-zinc-200">{formatSize(shareData.totalSize)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Expires</dt>
                    <dd className="text-zinc-200">{formatDate(shareData.expiresAt)}</dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Expiry notice */}
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3.5">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <p className="text-sm leading-relaxed text-amber-200/80">
                These files are deleted permanently when the timer ends. Download anything you need before then.
              </p>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-white/5 py-6 text-center text-xs text-zinc-600">
        Made by{' '}
        <a
          href="https://sushanka.com.np"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-zinc-400 transition-colors hover:text-indigo-400"
        >
          Sushank
        </a>
      </footer>
    </div>
  )
}
