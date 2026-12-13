export type MediaKind = "video" | "audio"

export type ServiceResult<T> = { ok: true; data: T } | { ok: false; error: string }
export type ActionResponse<T> = { ok: true; data: T } | { ok: false; error: string }

export type ImportIssue = { row?: number; reason: string }
export type ImportSummary = { imported: number; skipped: number; errors: ImportIssue[] }

export type FolderCsvFile = { name: string; fileName: string; path: string }

export type FolderMediaFile = {
    name: string // بدون پسوند
    fileName: string
    path: string
    type: MediaKind
    csvFileName: string | null
    imageFileName: string | null // تصویر هم‌نام (برای thumbnail ویدئو)
}

export type FolderImageFile = { name: string; fileName: string; path: string }

export type FolderCheckResult = {
    ok: boolean
    canContinue: boolean
    message: string
    problems: string[]
    data: { media: FolderMediaFile[]; csv: FolderCsvFile[]; image: FolderImageFile | null }
}