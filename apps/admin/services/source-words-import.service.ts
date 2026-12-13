import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { cell, readCsv, toLatinDigits } from "./csv"
import { WORD_REQUIRED_COLUMNS } from "./import-config"
import type { ImportIssue, ImportSummary } from "./types"

const CHUNK_SIZE = 1000
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]

// A1..C2 یا ۱..۶ (ارقام فارسی هم مجاز)
function parseLevel(v: string): number | null {
    const s = toLatinDigits(v).toUpperCase()
    const i = LEVELS.indexOf(s)
    if (i >= 0) return i + 1
    const n = Number(s)
    return Number.isInteger(n) && n >= 1 && n <= 6 ? n : null
}

type WordPayload = {
    row: number
    en: string
    fa: string
    level: number
    sense: string
    example: string
    example_fa: string
    media_names: string[] // جداکننده در CSV: ;
}

export async function importSourceWords(
    supabase: SupabaseClient,
    sourceId: number,
    csvPath: string
): Promise<ImportSummary> {
    const fail = (reason: string): ImportSummary => ({ imported: 0, skipped: 0, errors: [{ reason }] })

    const { data: source, error: sourceError } = await supabase
        .from("sources")
        .select("id")
        .eq("id", sourceId)
        .eq("deleted", false)
        .maybeSingle()
    if (sourceError) return fail("بررسی منبع در دیتابیس ناموفق بود")
    if (!source) return fail("منبع در دیتابیس پیدا نشد")

    const csv = await readCsv(csvPath, WORD_REQUIRED_COLUMNS)
    if (!csv.ok) return fail(csv.error)

    const errors: ImportIssue[] = []
    const payload: WordPayload[] = []

    for (const { row, values } of csv.rows) {
        const en = cell(values, "en")
        const fa = cell(values, "fa")
        const level = parseLevel(cell(values, "level"))
        if (!en || !fa) {
            errors.push({ row, reason: "واژه انگلیسی یا ترجمه خالی است" })
            continue
        }
        if (!level) {
            errors.push({ row, reason: "سطح نامعتبر است" })
            continue
        }
        payload.push({
            row,
            en,
            fa,
            level,
            sense: cell(values, "sense"),
            example: cell(values, "example"),
            example_fa: cell(values, "example_fa"),
            media_names: cell(values, "media_ids").split(";").map((s) => s.trim()).filter(Boolean),
        })
    }

    let imported = 0
    let skipped = 0
    for (let i = 0; i < payload.length; i += CHUNK_SIZE) {
        const chunk = payload.slice(i, i + CHUNK_SIZE)
        const { data, error } = await supabase.rpc("import_source_words_with_media", {
            p_source_id: sourceId,
            p_rows: chunk,
        })
        if (error) {
            errors.push({ reason: `ردیف‌های ${chunk[0].row} تا ${chunk.at(-1)!.row} ثبت نشدند: ${error.message}` })
            continue
        }
        const res = data as { imported: number; skipped: number; errors: ImportIssue[] }
        imported += res.imported
        skipped += res.skipped
        errors.push(...res.errors)
    }

    return { imported, skipped, errors }
}