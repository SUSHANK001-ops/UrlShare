'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { QRCodeSVG } from 'qrcode.react'
import {
  CloudUpload,
  X,
  Check,
  Copy,
  Clock,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ArrowRight,
  Lock,
} from 'lucide-react'
import { uploadFiles } from '../services/uploadService'
import { getStorageStatus, type StorageStatus } from '../services/downloadService'
import { formatSize, FileTypeIcon } from '../lib/utils'

interface ShareResult {
  shareUrl: string
  fileCount: number
  totalSize: number
  uploadedFiles: Array<{ fileName: string; size: number }>
  failedFiles: Array<{ fileName: string; error: string }>
  expiresAt: string
}

const MAX_TOTAL_SIZE = 1024 * 1024 * 1024 // 1GB per share
const MAX_FILES = 20

const EXPIRY_OPTIONS = [
  { value: 0.167, label: '10 min' },
  { value: 0.5, label: '30 min' },
  { value: 1, label: '1 hour' },
  { value: 6, label: '6 hours' },
  { value: 12, label: '12 hours' },
  { value: 24, label: '24 hours' },
]

const PASSWORD_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?'

function generatePassword(length = 12) {
  const randomValues = new Uint32Array(length)
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(randomValues)
    return Array.from(randomValues, (v) => PASSWORD_CHARACTERS[v % PASSWORD_CHARACTERS.length]).join('')
  }
  return Array.from({ length }, () => PASSWORD_CHARACTERS[Math.floor(Math.random() * PASSWORD_CHARACTERS.length)]).join('')
}

const Uploder = () => {
  const [files, setFiles] = useState<File[]>([])
  const [shareResult, setShareResult] = useState<ShareResult | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [totalProgress, setTotalProgress] = useState(0)
  const [deleteTimeHours, setDeleteTimeHours] = useState(1)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [storage, setStorage] = useState<StorageStatus | null>(null)
  const [copied, setCopied] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)

  const totalSize = files.reduce((sum, f) => sum + f.size, 0)
  const storageFull = storage?.isFull === true

  const refreshStorage = useCallback(async () => {
    try {
      setStorage(await getStorageStatus())
    } catch {
      // status is informational only
    }
  }, [])

  useEffect(() => {
    refreshStorage()
  }, [refreshStorage])

  const addFiles = useCallback(
    (incoming: File[]) => {
      if (incoming.length === 0) return

      setFiles((current) => {
        const next = [...current]
        let runningSize = next.reduce((s, f) => s + f.size, 0)

        for (const file of incoming) {
          if (next.length >= MAX_FILES) {
            toast.error(`Maximum ${MAX_FILES} files per share`)
            break
          }
          if (next.some((f) => f.name === file.name && f.size === file.size)) {
            continue
          }
          runningSize += file.size
          if (runningSize > MAX_TOTAL_SIZE) {
            toast.error(`Total size exceeds the 1GB limit per share`)
            break
          }
          next.push(file)
        }
        return next
      })
    },
    []
  )

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(Array.from(e.target.files || []))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    dragDepth.current = 0
    setIsDragging(false)
    if (isUploading) return
    addFiles(Array.from(e.dataTransfer.files || []))
  }

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    dragDepth.current += 1
    if (e.dataTransfer.types.includes('Files')) setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    dragDepth.current -= 1
    if (dragDepth.current <= 0) setIsDragging(false)
  }

  const removeFile = (index: number) => {
    setFiles((current) => current.filter((_, i) => i !== index))
  }

  const copyToClipboard = async (text: string, message = 'Copied to clipboard') => {
    await navigator.clipboard.writeText(text)
    toast.success(message)
  }

  const handleUpload = async () => {
    if (files.length === 0) {
      toast.error('Add at least one file first')
      return
    }
    if (storageFull) {
      toast.error('Storage is full. Uploads are paused until space frees up.')
      return
    }

    setIsUploading(true)
    setTotalProgress(0)
    setShareResult(null)

    try {
      const response = await uploadFiles(files, deleteTimeHours, password, (event) => {
        if (event.total) setTotalProgress(Math.round((event.loaded / event.total) * 100))
      })

      setShareResult({
        shareUrl: response.shareUrl,
        fileCount: response.fileCount,
        totalSize: response.totalSize,
        uploadedFiles: response.uploadedFiles,
        failedFiles: response.failedFiles,
        expiresAt: response.expiresAt,
      })

      setFiles([])
      setPassword('')
      setShowPassword(false)
      toast.success('Share link is ready')
      refreshStorage()
    } catch (error: unknown) {
      const uploadError = error as { response?: { data?: { error?: string; code?: string } }; message?: string }
      const message = uploadError.response?.data?.error || uploadError.message || 'Unknown error'
      if (uploadError.response?.data?.code === 'STORAGE_FULL') {
        toast.error(message, { autoClose: 6000 })
        refreshStorage()
      } else {
        toast.error(`Upload failed: ${message}`)
      }
    } finally {
      setIsUploading(false)
      setTotalProgress(0)
    }
  }

  const copyShareUrl = () => {
    if (!shareResult) return
    copyToClipboard(shareResult.shareUrl, 'Share link copied')
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const expiryLabel = EXPIRY_OPTIONS.find((o) => o.value === deleteTimeHours)?.label || ''

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Hero */}
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Share files in seconds
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-zinc-400 sm:text-base">
          Upload up to 1GB, get a short link and QR code. Files delete themselves when the timer runs out.
        </p>
      </div>

      {/* Storage-full banner */}
      {storageFull && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <div>
            <p className="text-sm font-semibold text-red-300">Storage is full</p>
            <p className="mt-0.5 text-sm text-red-400/80">
              The 9.5GB storage limit has been reached. Uploads are paused until space frees up — please try again later.
            </p>
          </div>
        </div>
      )}

      {/* Dropzone */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        className={`card group cursor-pointer p-8 text-center transition-all sm:p-12 ${
          isDragging
            ? 'border-indigo-400/60 bg-indigo-500/10'
            : 'border-dashed hover:border-white/25 hover:bg-white/[0.05]'
        } ${isUploading || storageFull ? 'pointer-events-none opacity-50' : ''}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileSelect}
          disabled={isUploading}
          className="hidden"
          accept="*/*"
        />
        <div
          className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border transition-all ${
            isDragging
              ? 'border-indigo-400/50 bg-indigo-500/20 scale-110'
              : 'border-white/10 bg-white/5 group-hover:border-indigo-400/40 group-hover:bg-indigo-500/10'
          }`}
        >
          <CloudUpload className={`h-7 w-7 transition-colors ${isDragging ? 'text-indigo-300' : 'text-zinc-400 group-hover:text-indigo-300'}`} />
        </div>
        <p className="text-base font-medium text-white">
          {isDragging ? 'Drop files to add them' : 'Drag files here, or click to browse'}
        </p>
        <p className="mt-2 text-sm text-zinc-500">
          Up to <span className="font-medium text-zinc-300">1GB</span> total &middot; max {MAX_FILES} files per share
        </p>
      </div>

      {/* Selected files */}
      {files.length > 0 && (
        <div className="card mt-6 p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              {files.length} file{files.length > 1 ? 's' : ''} selected
            </h2>
            <button
              onClick={() => setFiles([])}
              disabled={isUploading}
              className="text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-300"
            >
              Clear all
            </button>
          </div>

          <div className="nice-scroll max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {files.map((file, index) => (
              <div
                key={`${file.name}-${file.size}-${index}`}
                className="flex items-center gap-3 rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2.5"
              >
                <FileTypeIcon name={file.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-zinc-100">{file.name}</p>
                  <p className="text-xs text-zinc-500">{formatSize(file.size)}</p>
                </div>
                <button
                  onClick={() => removeFile(index)}
                  disabled={isUploading}
                  className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-white/10 hover:text-red-400 disabled:opacity-40"
                  aria-label={`Remove ${file.name}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Size meter */}
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-xs text-zinc-500">
              <span>Share size</span>
              <span className="font-mono">{formatSize(totalSize)} / 1 GB</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all ${totalSize / MAX_TOTAL_SIZE > 0.9 ? 'bg-amber-400' : 'bg-indigo-500'}`}
                style={{ width: `${Math.min(100, (totalSize / MAX_TOTAL_SIZE) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Options */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {/* Expiry */}
        <div className="card p-5">
          <div className="mb-3 flex items-center gap-2">
            <Clock className="h-4 w-4 text-indigo-400" />
            <span className="label normal-case! tracking-normal! text-sm! font-semibold! text-white!">
              Auto-delete after
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {EXPIRY_OPTIONS.map((option) => (
              <button
                key={option.value}
                onClick={() => setDeleteTimeHours(option.value)}
                disabled={isUploading}
                className={`pill ${deleteTimeHours === option.value ? 'pill-active' : ''}`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-zinc-500">
            Files are permanently deleted from storage when the timer ends.
          </p>
        </div>

        {/* Password */}
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-indigo-400" />
              <span className="label normal-case! tracking-normal! text-sm! font-semibold! text-white!">
                Password <span className="font-normal text-zinc-500">(optional)</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const generated = generatePassword()
                setPassword(generated)
                setShowPassword(true)
              }}
              disabled={isUploading}
              className="flex items-center gap-1 text-xs font-medium text-indigo-400 transition-colors hover:text-indigo-300 disabled:opacity-40"
            >
              <RefreshCw className="h-3 w-3" />
              Generate
            </button>
          </div>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isUploading}
              placeholder="Leave blank for a public share"
              className="input pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              disabled={isUploading || !password}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 transition-colors hover:text-zinc-300 disabled:opacity-40"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-zinc-500">
            Recipients must enter this password before they can download.
          </p>
        </div>
      </div>

      {/* Upload action */}
      {files.length > 0 && (
        <div className="mt-6">
          {isUploading && (
            <div className="mb-3">
              <div className="mb-1.5 flex justify-between text-xs text-zinc-500">
                <span>Uploading…</span>
                <span className="font-mono">{totalProgress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                  style={{ width: `${totalProgress}%` }}
                />
              </div>
            </div>
          )}
          <button
            onClick={handleUpload}
            disabled={isUploading || storageFull}
            className="btn-primary w-full py-4! text-base"
          >
            {isUploading ? (
              'Uploading…'
            ) : (
              <>
                Get share link
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
          {storage && !storageFull && storage.percentUsed > 80 && (
            <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-amber-400/90">
              <AlertTriangle className="h-3.5 w-3.5" />
              Service storage is {storage.percentUsed}% full — {formatSize(storage.availableBytes)} remaining
            </p>
          )}
        </div>
      )}

      {/* Result */}
      {shareResult && (
        <div className="card mt-8 overflow-hidden">
          <div className="border-b border-white/5 bg-emerald-500/[0.07] px-5 py-4 sm:px-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">Your share is live</h2>
              </div>
              <button
                onClick={() => setShareResult(null)}
                className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-white/10 hover:text-zinc-300"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            {/* Link */}
            <label className="label mb-2">Share link</label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={shareResult.shareUrl}
                onFocus={(e) => e.target.select()}
                className="input flex-1 font-mono! text-[13px]!"
              />
              <button onClick={copyShareUrl} className={copied ? 'btn-success shrink-0' : 'btn-primary shrink-0'}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              Anyone with this link can download all {shareResult.fileCount} file{shareResult.fileCount > 1 ? 's' : ''} for the next {expiryLabel}.
            </p>

            {/* QR + files */}
            <div className="mt-6 grid gap-6 sm:grid-cols-[auto_1fr]">
              <div className="flex flex-col items-center">
                <div className="rounded-xl bg-white p-3">
                  <QRCodeSVG value={shareResult.shareUrl} size={132} level="M" />
                </div>
                <p className="mt-2.5 max-w-[150px] text-center text-[11px] leading-snug text-zinc-500">
                  Scan with a phone camera to open the link
                </p>
              </div>

              <div className="min-w-0">
                <label className="label mb-2">Files in this share</label>
                <div className="nice-scroll max-h-44 space-y-1.5 overflow-y-auto pr-1">
                  {shareResult.uploadedFiles.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-3 rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2.5"
                    >
                      <FileTypeIcon name={file.fileName} className="h-4 w-4" />
                      <p className="min-w-0 flex-1 truncate text-sm text-zinc-100">{file.fileName}</p>
                      <span className="shrink-0 text-xs text-zinc-500">{formatSize(file.size)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3 text-xs text-zinc-500">
                  <span>Total {formatSize(shareResult.totalSize)}</span>
                  <span className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    Expires in {expiryLabel}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Uploder
