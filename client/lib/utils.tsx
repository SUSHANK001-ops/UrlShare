import React from 'react'
import {
  File,
  FileText,
  FileCode,
  Image,
  Film,
  Music,
  Archive,
} from 'lucide-react'

export function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB'
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB'
}

export function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleString()
}

export function formatRemaining(expiresAt: string): string {
  const diff = new Date(expiresAt).getTime() - Date.now()
  if (diff <= 0) return 'Expired'

  const totalSeconds = Math.floor(diff / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`
  return `${seconds}s`
}

const ICON_MAP: Array<[string[], React.ElementType, string]> = [
  [['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico'], Image, 'text-sky-400'],
  [['mp4', 'mkv', 'mov', 'avi', 'webm', 'm4v'], Film, 'text-violet-400'],
  [['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac'], Music, 'text-emerald-400'],
  [['zip', 'rar', '7z', 'tar', 'gz', 'bz2'], Archive, 'text-amber-400'],
  [['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'cs', 'go', 'rs', 'rb', 'php', 'html', 'css', 'json', 'xml', 'yml', 'yaml', 'sql', 'sh'], FileCode, 'text-indigo-400'],
  [['txt', 'md', 'pdf', 'doc', 'docx', 'rtf', 'odt', 'csv', 'xls', 'xlsx', 'ppt', 'pptx'], FileText, 'text-rose-400'],
]

export function FileTypeIcon({ name, className = 'h-5 w-5' }: { name: string; className?: string }) {
  const ext = (name.split('.').pop() || '').toLowerCase()
  for (const [extensions, Icon, color] of ICON_MAP) {
    if (extensions.includes(ext)) {
      return <Icon className={`${className} ${color}`} />
    }
  }
  return <File className={`${className} text-zinc-400`} />
}
