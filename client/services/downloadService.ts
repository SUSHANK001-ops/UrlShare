import apiClient from './api'

export interface ShareFileInfo {
  id: string
  originalName: string
  fileSize: number
}

export interface ShareDetails {
  id: string
  shortCode: string
  downloadCount: number
  expiresAt: string
  totalSize: number
  fileCount: number
  passwordProtected: boolean
  files: ShareFileInfo[]
}

export interface StorageStatus {
  usedBytes: number
  maxBytes: number
  availableBytes: number
  isFull: boolean
  percentUsed: number
}

export const getShareInfo = async (shortCode: string, password = ''): Promise<ShareDetails> => {
  const response = await apiClient.get<ShareDetails>(`/download/${shortCode}`, {
    headers: password.trim() ? { 'x-share-password': password.trim() } : {},
  })
  return response.data
}

export const getStorageStatus = async (): Promise<StorageStatus> => {
  const response = await apiClient.get<StorageStatus>('/storage/status')
  return response.data
}

export const downloadFileFromShare = async (
  shortCode: string,
  fileId: string,
  fileName: string,
  password = '',
  onDownloadProgress?: (percent: number) => void
) => {
  try {
    const response = await apiClient.get(`/download/${shortCode}/file/${fileId}`, {
      responseType: 'blob',
      headers: password.trim() ? { 'x-share-password': password.trim() } : {},
      timeout: 0, // large files need as long as they need
      onDownloadProgress: onDownloadProgress
        ? (event) => {
            const total = event.total ?? 0
            if (total > 0) onDownloadProgress(Math.round((event.loaded / total) * 100))
          }
        : undefined,
    })

    const blobUrl = window.URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = blobUrl
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(blobUrl)
  } catch (error) {
    console.error('Download failed:', error)
    throw new Error('Failed to download file')
  }
}
