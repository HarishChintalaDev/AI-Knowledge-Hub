import { type ChangeEvent, type DragEvent, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Clock3,
  File,
  FileText,
  Folder,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { api } from '../lib/api'
import ConfirmModal from '../components/ConfirmModal'
import Modal from '../components/ui/Modal'
import Button from '../components/ui/Button'
import Badge from '../components/ui/Badge'
import Card from '../components/ui/Card'
import { formatBytes, formatDate } from '../lib/utils'
import type { DocumentItem, Workspace } from '../types'

const SUPPORTED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md', '.csv', '.zip']

function isSupportedFile(name: string): boolean {
  const lower = name.toLowerCase()
  if (lower.startsWith('.') || lower.startsWith('~$') || lower === 'thumbs.db') return false
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext))
}

async function extractFilesFromDataTransfer(dataTransfer: DataTransfer): Promise<File[]> {
  const items = Array.from(dataTransfer.items || [])
  const results: File[] = []

  const readEntry = async (entry: any): Promise<void> => {
    if (entry.isFile) {
      await new Promise<void>((resolve) => {
        entry.file(
          (f: File) => {
            if (isSupportedFile(f.name)) results.push(f)
            resolve()
          },
          () => resolve()
        )
      })
    } else if (entry.isDirectory) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') return
      const reader = entry.createReader()
      const readBatch = async (): Promise<void> => {
        const batch: any[] = await new Promise((resolve) => {
          reader.readEntries(
            (entries: any[]) => resolve(entries || []),
            () => resolve([])
          )
        })
        if (batch.length > 0) {
          for (const child of batch) {
            await readEntry(child)
          }
          await readBatch()
        }
      }
      await readBatch()
    }
  }

  if (items.length && typeof items[0].webkitGetAsEntry === 'function') {
    for (const item of items) {
      const entry = item.webkitGetAsEntry()
      if (entry) await readEntry(entry)
    }
  } else if (dataTransfer.files?.length) {
    for (let i = 0; i < dataTransfer.files.length; i++) {
      const file = dataTransfer.files[i]
      if (isSupportedFile(file.name)) results.push(file)
    }
  }
  return results
}

interface UploadStats {
  total: number
  completed: number
  failed: number
  currentFile: string
}

export default function DocumentsPage({ workspace }: { workspace: Workspace }) {
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [modal, setModal] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [uploadStats, setUploadStats] = useState<UploadStats | null>(null)
  const [docToDelete, setDocToDelete] = useState<DocumentItem | null>(null)
  const [deletingDoc, setDeletingDoc] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)

  const load = async () => {
    try {
      const items = await api.documents(workspace.id)
      setDocuments(items)
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load documents.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [workspace.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!documents.some((d) => d.status === 'queued' || d.status === 'indexing')) return
    const timer = window.setInterval(load, 2500)
    return () => window.clearInterval(timer)
  }, [documents]) // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async (files: FileList | File[]) => {
    const selected = Array.from(files).filter((f) => isSupportedFile(f.name))
    if (!selected.length) {
      setError('No supported files (.pdf, .docx, .txt, .md, .csv, .zip) found.')
      return
    }

    setUploading(true)
    setError('')

    let completedCount = 0
    let failedCount = 0
    const total = selected.length

    setUploadStats({
      total,
      completed: 0,
      failed: 0,
      currentFile: selected[0]?.name || '',
    })

    const CONCURRENCY = 3
    let cursor = 0

    const worker = async () => {
      while (cursor < selected.length) {
        const idx = cursor++
        const file = selected[idx]
        setUploadStats((prev) => (prev ? { ...prev, currentFile: file.name } : null))
        try {
          if (file.name.toLowerCase().endsWith('.zip')) {
            await api.uploadZip(workspace.id, file)
          } else {
            await api.upload(workspace.id, file)
          }
          completedCount++
        } catch {
          failedCount++
        }
        setUploadStats((prev) =>
          prev ? { ...prev, completed: completedCount, failed: failedCount } : null
        )
      }
    }

    try {
      const workers = Array.from(
        { length: Math.min(CONCURRENCY, selected.length) },
        () => worker()
      )
      await Promise.all(workers)
      await load()
      if (failedCount > 0) {
        setError(`Uploaded ${completedCount} file(s). ${failedCount} file(s) failed or exceeded size limits.`)
      } else {
        setModal(false)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Upload batch failed.')
    } finally {
      setUploading(false)
      setUploadStats(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!docToDelete) return
    setDeletingDoc(true)
    try {
      await api.deleteDocument(docToDelete.id)
      setDocuments((items) => items.filter((item) => item.id !== docToDelete.id))
      setDocToDelete(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Delete failed.')
    } finally {
      setDeletingDoc(false)
    }
  }

  const ready = documents.filter((doc) => doc.status === 'ready').length
  const indexing = documents.filter((doc) => ['queued', 'indexing'].includes(doc.status)).length
  const totalSize = documents.reduce((sum, doc) => sum + doc.size_bytes, 0)
  const filtered = documents.filter((doc) =>
    doc.name.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="eyebrow">Knowledge Library</span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Workspace Documents
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Manage your knowledge base, upload source files, and monitor indexing status.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={load}
            leftIcon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden="true" />}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setModal(true)}
            leftIcon={<Plus size={15} aria-hidden="true" />}
          >
            Upload files
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-400"
        >
          <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <Card variant="default">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Documents</span>
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <FileText size={16} aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {documents.length}
          </div>
        </Card>

        <Card variant="default">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Ready for Search</span>
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 size={16} aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
            {ready}
          </div>
        </Card>

        <Card variant="default">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Processing / Indexing</span>
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              <LoaderCircle size={16} className={indexing ? 'animate-spin' : ''} aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {indexing}
          </div>
        </Card>

        <Card variant="default">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Indexed Storage</span>
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <File size={16} aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {formatBytes(totalSize)}
          </div>
        </Card>
      </div>

      {/* Main Table Card */}
      <Card variant="default" className="p-0 overflow-hidden">
        {/* Table Search & Title Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 p-4 dark:border-slate-800/80">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            All Documents ({documents.length})
          </h2>

          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents by name..."
              className="h-8 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 dark:border-slate-800 dark:bg-[#0d1117] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800/80 dark:bg-slate-900/30 dark:text-slate-400">
                <th className="px-4 py-3">Document Name</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Chunks</th>
                <th className="px-4 py-3">File Size</th>
                <th className="px-4 py-3">Uploaded</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center">
                    <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-emerald-600" aria-hidden="true" />
                    <span className="mt-2 block text-xs text-slate-400">Loading documents...</span>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-xs text-slate-400 dark:text-slate-500">
                    {documents.length
                      ? 'No files match your search query.'
                      : 'No documents yet. Click "Upload files" to start grounding your assistant.'}
                  </td>
                </tr>
              ) : (
                filtered.map((doc) => (
                  <tr
                    key={doc.id}
                    className="group text-xs transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          <FileText size={16} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 max-w-xs sm:max-w-md">
                          <div className="truncate font-medium text-slate-800 dark:text-slate-200" title={doc.name}>
                            {doc.name}
                          </div>
                          <div className="mt-0.5 text-[10px] uppercase text-slate-400 dark:text-slate-500">
                            {doc.name.split('.').pop()}
                          </div>
                          {doc.error && (
                            <div className="mt-1 truncate text-[11px] text-rose-500 dark:text-rose-400" title={doc.error}>
                              {doc.error}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <DocumentStatusBadge status={doc.status} />
                    </td>

                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                      {doc.chunk_count || '—'}
                    </td>

                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                      {formatBytes(doc.size_bytes)}
                    </td>

                    <td className="px-4 py-3.5 text-slate-500 dark:text-slate-400">
                      {formatDate(doc.created_at)}
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {doc.status === 'failed' && (
                          <button
                            type="button"
                            className="icon-btn hover:text-emerald-600 dark:hover:text-emerald-400"
                            onClick={async () => {
                              await api.retryDocument(doc.id)
                              await load()
                            }}
                            title="Retry indexing"
                            aria-label="Retry indexing"
                          >
                            <RefreshCw size={14} aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn hover:text-rose-600 dark:hover:text-rose-400"
                          onClick={() => setDocToDelete(doc)}
                          title="Delete document"
                          aria-label="Delete document"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Upload Modal */}
      <Modal
        isOpen={modal}
        title="Upload knowledge documents"
        description="Supported formats: PDF, DOCX, TXT, MD, CSV, or ZIP folder archive (up to 25 MB per file). Folders and archives are automatically extracted and indexed."
        onClose={() => { if (!uploading) setModal(false) }}
        busy={uploading}
        size="md"
      >
        <div
          onDragOver={(e: DragEvent) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={async (e: DragEvent) => {
            e.preventDefault()
            setDragging(false)
            if (uploading) return
            const files = await extractFilesFromDataTransfer(e.dataTransfer)
            if (files.length) {
              void upload(files)
            } else {
              setError('No supported files (.pdf, .docx, .txt, .md, .csv, .zip) found in dropped item.')
            }
          }}
          className={`flex min-h-[240px] flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
            dragging
              ? 'border-emerald-500 bg-emerald-50/60 dark:border-emerald-500 dark:bg-emerald-950/30'
              : 'border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/30'
          }`}
        >
          {uploading && uploadStats ? (
            <div className="w-full max-w-sm space-y-4 py-2 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
                <LoaderCircle size={28} className="animate-spin" aria-hidden="true" />
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Uploading and Queueing Documents
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {uploadStats.completed + uploadStats.failed} of {uploadStats.total} files processed
                </p>
              </div>

              {/* Progress bar */}
              <div className="space-y-1.5 text-left">
                <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Progress</span>
                  <span>{Math.round(((uploadStats.completed + uploadStats.failed) / uploadStats.total) * 100)}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                    style={{
                      width: `${Math.round(((uploadStats.completed + uploadStats.failed) / uploadStats.total) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {uploadStats.currentFile && (
                <div className="flex items-center justify-center gap-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  <FileText size={12} className="shrink-0" />
                  <span className="truncate max-w-[260px] font-mono text-[11px]">{uploadStats.currentFile}</span>
                </div>
              )}

              {uploadStats.failed > 0 && (
                <div className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                  <AlertCircle size={12} />
                  <span>{uploadStats.failed} file(s) failed</span>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                <UploadCloud size={26} aria-hidden="true" />
              </div>

              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                Drag and drop files or entire folders here
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
                Nested subfolders are automatically scanned. You can also upload a compressed .ZIP archive.
              </p>

              {/* Supported formats chips */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">PDF</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">DOCX</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">TXT</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">MD</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">CSV</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">ZIP</span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.md,.csv,.zip"
                className="hidden"
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  if (e.target.files?.length) {
                    void upload(e.target.files)
                    e.target.value = ''
                  }
                }}
              />

              <input
                ref={folderInputRef}
                type="file"
                multiple
                className="hidden"
                {...({ webkitdirectory: '', directory: '' } as Record<string, unknown>)}
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  if (e.target.files?.length) {
                    void upload(e.target.files)
                    e.target.value = ''
                  }
                }}
              />

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <FileText size={15} className="mr-1.5" />
                  Choose Files
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={uploading}
                  onClick={() => folderInputRef.current?.click()}
                >
                  <Folder size={15} className="mr-1.5" />
                  Choose Folder
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(docToDelete)}
        title="Delete document?"
        description={
          docToDelete
            ? `Are you sure you want to delete "${docToDelete.name}" and its indexed chunks? This source will no longer be available for answers.`
            : 'Are you sure you want to delete this document?'
        }
        confirmText="Delete document"
        cancelText="Cancel"
        isDestructive={true}
        isLoading={deletingDoc}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deletingDoc) setDocToDelete(null)
        }}
      />
    </div>
  )
}

function DocumentStatusBadge({ status }: { status: DocumentItem['status'] }) {
  if (status === 'ready') {
    return (
      <Badge variant="success" size="sm" icon={<CheckCircle2 size={12} aria-hidden="true" />}>
        Ready
      </Badge>
    )
  }
  if (status === 'indexing') {
    return (
      <Badge variant="warning" size="sm" icon={<LoaderCircle size={12} className="animate-spin" aria-hidden="true" />}>
        Indexing
      </Badge>
    )
  }
  if (status === 'queued') {
    return (
      <Badge variant="default" size="sm" icon={<Clock3 size={12} aria-hidden="true" />}>
        Queued
      </Badge>
    )
  }
  return (
    <Badge variant="error" size="sm" icon={<AlertCircle size={12} aria-hidden="true" />}>
      Failed
    </Badge>
  )
}
