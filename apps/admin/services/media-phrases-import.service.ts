import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { cell, readCsv, toLatinDigits } from "./csv"
import { PHRASE_REQUIRED_COLUMNS } from "./import-config"
import type { ImportIssue, ImportSummary } from "./types"

const CHUNK_SIZE = 500

const parseMs = (v: string) => {
    const s = toLatinDigits(v)
    if (!/^\d+$/.test(s)) return null
    const n = Number(s)
    return Number.isSafeInteger(n) ? n : null
}

const parseBool = (v: string): boolean | null => {
    const s = v.trim().toLowerCase()
    if (["", "false", "0", "no", "n"].includes(s)) return false
    if (["true", "1", "yes", "y"].includes(s)) return true
    return null
}

// مطابق CHECK دیتابیس: object با version عددی و sentences غیرخالی
function parseContent(raw: string): { content: Record<string, unknown> } | { error: string } {
    if (!raw) return { error: "ستون content خالی است" }
    let json: unknown
    try {
        json = JSON.parse(raw)
    } catch {
        return { error: "content یک JSON معتبر نیست" }
    }
    if (!json || typeof json !== "object" || Array.isArray(json)) return { error: "content باید یک شیء JSON باشد" }
    const content = json as Record<string, unknown>
    if (!Array.isArray(content.sentences) || content.sentences.length === 0) return { error: "content جمله‌ای ندارد" }
    if (typeof content.version !== "number") content.version = 1
    return { content }
}

export async function importMediaPhrases(
    supabase: SupabaseClient,
    mediaName: string,
    csvPath: string
): Promise<ImportSummary> {
    const fail = (reason: string): ImportSummary => ({ imported: 0, skipped: 0, errors: [{ reason }] })

    const { data: media, error: mediaError } = await supabase
        .from("media")
        .select("id")
        .eq("name", mediaName)
        .is("deleted_at", null)
        .maybeSingle()
    if (mediaError) return fail("بررسی مدیا در دیتابیس ناموفق بود")
    if (!media) return fail(`مدیا با نام «${mediaName}» در دیتابیس پیدا نشد`)

    const csv = await readCsv(csvPath, PHRASE_REQUIRED_COLUMNS)
    if (!csv.ok) return fail(csv.error)

    const { data: existing, error: existingError } = await supabase
        .from("phrases")
        .select("start_ms, end_ms")
        .eq("media_id", media.id)
        .is("deleted_at", null)
    if (existingError) return fail("دریافت عبارت‌های فعلی ناموفق بود")

    const seen = new Set((existing ?? []).map((p) => `${p.start_ms}-${p.end_ms}`))
    const errors: ImportIssue[] = []
    const valid: { row: number; record: Record<string, unknown> }[] = []
    let skipped = 0

    for (const { row, values } of csv.rows) {
        const startMs = parseMs(cell(values, "start_ms"))
        const endMs = parseMs(cell(values, "end_ms"))
        if (startMs === null || endMs === null) {
            errors.push({ row, reason: "start_ms یا end_ms عدد صحیح نیست" })
            continue
        }
        if (endMs <= startMs) {
            errors.push({ row, reason: "end_ms باید بزرگ‌تر از start_ms باشد" })
            continue
        }
        const isInstruction = parseBool(cell(values, "is_instruction"))
        if (isInstruction === null) {
            errors.push({ row, reason: "مقدار is_instruction نامعتبر است" })
            continue
        }
        const parsed = parseContent(cell(values, "content"))
        if ("error" in parsed) {
            errors.push({ row, reason: parsed.error })
            continue
        }
        const key = `${startMs}-${endMs}`
        if (seen.has(key)) {
            skipped++
            continue
        }
        seen.add(key)
        valid.push({
            row,
            record: { media_id: media.id, start_ms: startMs, end_ms: endMs, is_instruction: isInstruction, content: parsed.content },
        })
    }

    let imported = 0
    for (let i = 0; i < valid.length; i += CHUNK_SIZE) {
        const chunk = valid.slice(i, i + CHUNK_SIZE)
        const { error } = await supabase.from("phrases").insert(chunk.map((c) => c.record))
        if (error) {
            errors.push({ reason: `ردیف‌های ${chunk[0].row} تا ${chunk.at(-1)!.row} ثبت نشدند: ${error.message}` })
        } else {
            imported += chunk.length
        }
    }

    return { imported, skipped, errors }
}