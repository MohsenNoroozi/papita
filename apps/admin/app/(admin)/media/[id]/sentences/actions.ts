"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import {
    MAX_IMPORT_PHRASES,
    type ImportedPhrase,
    type ImportPhraseRowInput,
    type ImportPhrasesReport,
} from "@/lib/import-phrases"

export type PhraseInput = {
    startMs: number
    endMs: number
    isInstruction: boolean
    sentences: { en: string; fa: string; isFeatured: boolean }[]
}
export type PhraseActionResult = { ok: true; id?: number } | { ok: false; error: string }

const fail = (error: string): PhraseActionResult => ({ ok: false, error })
const validId = (id: number) => Number.isInteger(id) && id > 0

async function authenticatedClient() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    return user ? supabase : null
}

function validInput(input: PhraseInput) {
    return Number.isFinite(input.startMs) && input.startMs >= 0 &&
        Number.isFinite(input.endMs) && input.endMs > input.startMs &&
        typeof input.isInstruction === "boolean" &&
        Array.isArray(input.sentences) && input.sentences.length > 0 &&
        input.sentences.every((line) => typeof line.en === "string" && typeof line.fa === "string" && typeof line.isFeatured === "boolean")
    // && input.sentences.some((line) => line.en.trim() || line.fa.trim())
}

function contentOf(sentences: PhraseInput["sentences"]) {
    return {
        version: 1,
        sentences: sentences.map((line, index) => ({
            text: line.en,
            translations: { fa: line.fa },
            position: index,
            isFeatured: line.isFeatured,
        })),
    }
}

export async function createPhrase(mediaId: number, input: PhraseInput): Promise<PhraseActionResult> {
    if (!validId(mediaId) || !validInput(input)) return fail("اطلاعات عبارت نامعتبر است")
    const supabase = await authenticatedClient()
    if (!supabase) return fail("لطفاً دوباره وارد شوید")
    const { data, error } = await supabase.from("phrases").insert({
        media_id: mediaId,
        start_ms: Math.round(input.startMs),
        end_ms: Math.round(input.endMs),
        is_instruction: input.isInstruction,
        content: contentOf(input.sentences),
    }).select("id").single()
    if (error) return fail(error.code === "42501" ? "دسترسی لازم را ندارید" : "ذخیره عبارت انجام نشد")
    return { ok: true, id: data.id }
}

export async function updatePhrase(phraseId: number, input: PhraseInput): Promise<PhraseActionResult> {
    if (!validId(phraseId) || !validInput(input)) return fail("اطلاعات عبارت نامعتبر است")
    const supabase = await authenticatedClient()
    if (!supabase) return fail("لطفاً دوباره وارد شوید")
    const { data, error } = await supabase.from("phrases").update({
        start_ms: Math.round(input.startMs),
        end_ms: Math.round(input.endMs),
        is_instruction: input.isInstruction,
        content: contentOf(input.sentences),
    }).eq("id", phraseId).select("id")
    if (error) return fail(error.code === "42501" ? "دسترسی لازم را ندارید" : "ذخیره عبارت انجام نشد")
    if (!data?.length) return fail("عبارت پیدا نشد یا دسترسی لازم را ندارید")
    return { ok: true }
}

export async function deletePhrase(phraseId: number): Promise<PhraseActionResult> {
    if (!validId(phraseId)) return fail("عبارت نامعتبر است")
    const supabase = await authenticatedClient()
    if (!supabase) return fail("لطفاً دوباره وارد شوید")
    const { data, error } = await supabase.from("phrases").update({ deleted_at: Date.now() }).eq("id", phraseId).select("id")
    if (error) return fail(error.code === "42501" ? "دسترسی لازم را ندارید" : "حذف عبارت انجام نشد")
    if (!data?.length) return fail("عبارت پیدا نشد یا دسترسی لازم را ندارید")
    return { ok: true }
}

// ------------------------------------------------------------
// ایمپورت دسته‌ای از CSV (ستون‌ها: start_ms, end_ms, content)
// ------------------------------------------------------------
export type ImportPhrasesResult =
    | { ok: true; report: ImportPhrasesReport; phrases: ImportedPhrase[] }
    | { ok: false; error: string }

const toLatinDigits = (s: string) =>
    s
        .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
        .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))

function parseMs(v: unknown): number | null {
    const s = toLatinDigits(typeof v === "string" ? v.trim() : "")
    if (!/^\d+$/.test(s)) return null
    const n = Number(s)
    return Number.isSafeInteger(n) ? n : null
}

// content خام CSV → جملات استاندارد؛ در صورت نامعتبر بودن، دلیل خطا
function parseContent(raw: unknown): { sentences: PhraseInput["sentences"] } | { error: string } {
    if (typeof raw !== "string" || !raw.trim()) return { error: "ستون content خالی است" }

    let json: unknown
    try {
        json = JSON.parse(raw)
    } catch {
        return { error: "content یک JSON معتبر نیست" }
    }

    const list = (json as { sentences?: unknown } | null)?.sentences
    if (!Array.isArray(list) || list.length === 0) return { error: "content جمله‌ای ندارد" }

    const sentences = list
        .map((item, index) => {
            const s = (item ?? {}) as { text?: unknown; position?: unknown; isFeatured?: unknown; translations?: { fa?: unknown } }
            return {
                en: typeof s.text === "string" ? s.text : "",
                fa: typeof s.translations?.fa === "string" ? s.translations.fa : "",
                isFeatured: s.isFeatured === true,
                position: typeof s.position === "number" ? s.position : index,
            }
        })
        .sort((a, b) => a.position - b.position)
        .map(({ en, fa, isFeatured }) => ({ en, fa, isFeatured }))

    if (!sentences.some((s) => s.en.trim() || s.fa.trim())) return { error: "متن جمله‌ها خالی است" }
    return { sentences }
}

export async function importPhrases(mediaId: number, rows: ImportPhraseRowInput[]): Promise<ImportPhrasesResult> {
    if (!validId(mediaId) || !Array.isArray(rows) || rows.length === 0) {
        return { ok: false, error: "فایل ردیفی برای ایمپورت ندارد" }
    }
    if (rows.length > MAX_IMPORT_PHRASES) {
        return { ok: false, error: `حداکثر ${MAX_IMPORT_PHRASES} ردیف در هر بار ایمپورت مجاز است` }
    }

    const supabase = await authenticatedClient()
    if (!supabase) return { ok: false, error: "لطفاً دوباره وارد شوید" }

    // بازه‌های موجود؛ برای رد کردن موارد تکراری (ایمپورت دوباره‌ی همان فایل)
    const { data: existing, error: existingError } = await supabase
        .from("phrases")
        .select("start_ms, end_ms")
        .eq("media_id", mediaId)
        .is("deleted_at", null)
    if (existingError) return { ok: false, error: "دریافت عبارت‌های فعلی انجام نشد" }

    const seen = new Set((existing ?? []).map((p) => `${p.start_ms}-${p.end_ms}`))
    const valid: { media_id: number; start_ms: number; end_ms: number; content: ReturnType<typeof contentOf> }[] = []
    const invalid: ImportPhrasesReport["invalid"] = []
    let skipped = 0

    for (const r of rows) {
        const startMs = parseMs(r.startMs)
        const endMs = parseMs(r.endMs)
        if (startMs === null || endMs === null) {
            invalid.push({ row: r.row, reason: "زمان شروع یا پایان عدد صحیح (میلی‌ثانیه) نیست" })
            continue
        }
        if (endMs <= startMs) {
            invalid.push({ row: r.row, reason: "زمان پایان باید بعد از زمان شروع باشد" })
            continue
        }
        const parsed = parseContent(r.content)
        if ("error" in parsed) {
            invalid.push({ row: r.row, reason: parsed.error })
            continue
        }
        const key = `${startMs}-${endMs}`
        if (seen.has(key)) {
            skipped++
            continue
        }
        seen.add(key)
        valid.push({ media_id: mediaId, start_ms: startMs, end_ms: endMs, content: contentOf(parsed.sentences) })
    }

    let phrases: ImportedPhrase[] = []
    if (valid.length) {
        // یک insert = یک تراکنش؛ یا همه ثبت می‌شوند یا هیچ‌کدام
        // is_instruction در دیتابیس پیش‌فرض false دارد
        const { data, error } = await supabase
            .from("phrases")
            .insert(valid)
            .select("id, start_ms, end_ms, is_instruction, content")
        if (error) {
            if (error.code === "42501") return { ok: false, error: "دسترسی لازم را ندارید" }
            if (error.code === "23503") return { ok: false, error: "مدیا پیدا نشد" }
            return { ok: false, error: "ایمپورت عبارت‌ها انجام نشد" }
        }

        phrases = (data ?? []).map((p) => ({
            id: p.id,
            startMs: Number(p.start_ms),
            endMs: Number(p.end_ms),
            isInstruction: Boolean(p.is_instruction),
            sentences: (p.content as ReturnType<typeof contentOf>).sentences.map((s) => ({
                en: s.text,
                fa: s.translations.fa,
                isFeatured: s.isFeatured,
            })),
        }))
        revalidatePath(`/media/${mediaId}/sentences`)
        // تعداد عبارت هر مدیا در لیست مدیاهای منبع نمایش داده می‌شود
        revalidatePath("/sources/[id]/media", "page")
    }

    return {
        ok: true,
        phrases,
        report: {
            imported: phrases.length,
            skipped,
            invalid: invalid.slice(0, 50),
            invalidCount: invalid.length,
        },
    }
}
