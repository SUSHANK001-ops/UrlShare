'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'react-toastify'
import {
  Download,
  X,
  AlertCircle,
  Clock,
  Lock,
  ArrowRight,
  PackageOpen,
} from 'lucide-react'
import { getShareInfo, downloadFileFromShare, type ShareFileInfo } from '../services/downloadService'
import { formatSize, formatRemaining, FileTypeIcon } from '../lib/utils'

interface ShareInfo {
  shortCode: string
  status: 'idle' | 'loading' | 'success' | 'error'
  downloadCount?: number
  expiresAt?: string
  totalSize?: number
  fileCount?: number
  files?: ShareFileInfo[]
  error?: string
}

function useCountdown(expiresAt?: string) {
  const [, forceTick] = useState(0)
  useEffect(() => {
    if (!expiresAt) return
    const id = setInterval(() => forceTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [expiresAt])
  return expiresAt ? formatRemaining(expiresAt) : null
}

const Downloader = () => {
  const router = useRouter()
  const [input, setInput] = useState('')
  const [shareInfo, setShareInfo] = useState<ShareInfo | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState<Record<string, number>>({})
  const [needsPassword, setNeedsPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [accessPassword, setAccessPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [passwordAttempts, setPasswordAttempts] = useState(0)
  const remaining = useCountdown(shareInfo?.expiresAt)

  const extractShortCode = (value: string): string => {
    const urlMatch = value.match(/\/d\/([a-z0-9-]+)/i)
    if (urlMatch) return urlMatch[1]
    return value.trim()
  }

  const handleFetchShare = async () => {
    if (!input.trim()) {
      toast.error('Enter a share code or link first')
      return
    }

    const shortCode = extractShortCode(input)
    if (!shortCode) {
      toast.error('Invalid share code or link')
      return
    }

    setIsLoading(true)
    setNeedsPassword(false)
    setPasswordError('')
    setShareInfo({ shortCode, status: 'loading' })

    const submittedPassword = password.trim()

    try {
      const response = await getShareInfo(shortCode, submittedPassword)
      setAccessPassword(submittedPassword)
      setPassword('')
      setNeedsPassword(false)
      setPasswordError('')
      setPasswordAttempts(0)
      setShareInfo({
        shortCode,
        status: 'success',
        downloadCount: response.downloadCount,
        expiresAt: response.expiresAt,
        totalSize: response.totalSize,
        fileCount: response.fileCount,
        files: response.files,
      })
    } catch (error: any) {
      if (error.response?.status === 401) {
        setNeedsPassword(true)
        setShareInfo(null)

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
      setShareInfo({
        shortCode,
        status: 'error',
        error: error.response?.data?.error || 'Share not found or has expired',
      })
    } finally {
      setIsLoading(false)
    }
  }

  const triggerDownload = async (file: ShareFileInfo) => {
    if (!shareInfo?.shortCode || downloadProgress[file.id] !== undefined) return
    setDownloadProgress((p) => ({ ...p, [file.id]: 0 }))
    try {
      await downloadFileFromShare(shareInfo.shortCode, file.id, file.originalName, accessPassword, (percent) => {
        setDownloadProgress((p) => ({ ...p, [file.id]: percent }))
      })
      toast.success(`Downloaded ${file.originalName}`)
    } catch (error: any) {
      toast.error(error.message || 'Failed to download file')
    } finally {
      setDownloadProgress((p) => {
        const next = { ...p }
        delete next[file.id]
        return next
      })
    }
  }

  const downloadAll = async () => {
    if (!shareInfo?.files) return
    for (const file of shareInfo.files) {
      await triggerDownload(file)
    }
  }

  const clearAll = () => {
    setShareInfo(null)
    setInput('')
    setPassword('')
    setAccessPassword('')
    setPasswordError('')
    setPasswordAttempts(0)
    setNeedsPassword(false)
  }

  const isDownloading = Object.keys(downloadProgress).length > 0

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Hero */}
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Download a share
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-zinc-400 sm:text-base">
          Paste a share link or enter the 8-character code to see the files waiting for you.
        </p>
      </div>

      {/* Input */}
      <div className="card p-5 sm:p-6">
        <label className="label mb-2">Share link or code</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleFetchShare()}
            disabled={isLoading}
            placeholder="https://…/d/a1b2c3d4 or a1b2c3d4"
            className="input flex-1 font-mono! text-[13px]!"
          />
          <button
            onClick={handleFetchShare}
            disabled={isLoading || !input.trim() || (needsPassword && !password.trim())}
            className="btn-primary shrink-0"
          >
            {isLoading ? 'Fetching…' : (
              <>
                Fetch files
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Password gate */}
      {needsPassword && !shareInfo && (
        <div className="card mt-4 p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="icon-chip">
              <Lock className="h-5 w-5 text-indigo-400" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">This share is password protected</p>
              <p className="text-xs text-zinc-500">Enter the password to unlock the files.</p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleFetchShare()}
              disabled={isLoading}
              placeholder="Enter password"
              className="input flex-1"
            />
            <button
              onClick={handleFetchShare}
              disabled={isLoading || !password.trim()}
              className="btn-primary shrink-0"
            >
              {isLoading ? 'Unlocking…' : 'Unlock'}
            </button>
          </div>
          {passwordError && <p className="mt-3 text-sm text-red-400">{passwordError}</p>}
        </div>
      )}

      {/* Loading */}
      {shareInfo?.status === 'loading' && (
        <div className="card mt-4 flex items-center gap-3 p-5 sm:p-6">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
          <p className="text-sm text-zinc-400">Fetching share…</p>
        </div>
      )}

      {/* Error */}
      {shareInfo?.status === 'error' && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3.5">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-red-300">Couldn&apos;t open this share</p>
            <p className="mt-0.5 text-sm text-red-400/80">{shareInfo.error}</p>
          </div>
          <button onClick={clearAll} className="rounded-md p-1 text-zinc-500 transition-colors hover:text-zinc-300" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Files */}
      {shareInfo?.status === 'success' && shareInfo.files && (
        <div className="card mt-4 overflow-hidden">
          {/* Summary header */}
          <div className="flex items-center justify-between gap-4 border-b border-white/5 px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="icon-chip">
                <PackageOpen className="h-5 w-5 text-indigo-400" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {shareInfo.fileCount} file{(shareInfo.fileCount || 0) > 1 ? 's' : ''} &middot; {formatSize(shareInfo.totalSize || 0)}
                </p>
                <p className="text-xs text-zinc-500">{shareInfo.downloadCount} downloads so far</p>
              </div>
            </div>
            {remaining && (
              <span
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                  remaining === 'Expired'
                    ? 'border-red-500/30 bg-red-500/10 text-red-400'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {remaining === 'Expired' ? 'Expired' : `Expires in ${remaining}`}
              </span>
            )}
          </div>

          {/* File rows */}
          <div className="nice-scroll max-h-80 space-y-1.5 overflow-y-auto p-4 sm:p-5">
            {shareInfo.files.map((file) => {
              const progress = downloadProgress[file.id]
              const busy = progress !== undefined
              return (
                <div
                  key={file.id}
                  className="flex items-center gap-3 rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2.5"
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
                    onClick={() => triggerDownload(file)}
                    disabled={busy}
                    className="btn-secondary shrink-0 rounded-lg! px-3.5! py-2! text-xs!"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {busy ? `${progress}%` : 'Download'}
                  </button>
                </div>
              )
            })}
          </div>

          {/* Download all */}
          <div className="border-t border-white/5 p-4 sm:p-5">
            <button onClick={downloadAll} disabled={isDownloading} className="btn-success w-full">
              <Download className="h-4 w-4" />
              {isDownloading
                ? 'Downloading…'
                : shareInfo.files.length === 1
                  ? 'Download file'
                  : `Download all ${shareInfo.files.length} files`}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default Downloader
