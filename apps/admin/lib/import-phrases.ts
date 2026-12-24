export const MAX_IMPORT_PHRASES = 2000

// ردیف خام فایل CSV؛ اعتبارسنجی اصلی سمت سرور انجام می‌شود
export type ImportPhraseRowInput = {
    row: number // شمارهٔ ردیف در فایل (ردیف ۱ = هدر)
    startMs: string
    endMs: string
    content: string // JSON: {version, sentences:[{text, translations:{fa}}]}
}

export type ImportedPhrase = {
    id: number
    startMs: number
    endMs: number
    isInstruction: boolean
    sentences: { en: string; fa: string; isFeatured: boolean }[]
}

export type ImportPhrasesReport = {
    imported: number
    skipped: number // بازهٔ زمانی تکراری (از قبل در مدیا بوده یا تکراری در فایل)
    invalid: { row: number; reason: string }[]
    invalidCount: number
}
