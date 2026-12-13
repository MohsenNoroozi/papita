"use server"

import path from "node:path"
import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { checkFolder } from "@/services/folder-check.service"
import { createMediaFromFile, type CreateMediaResult } from "@/services/media-upload.service"
import { importMediaPhrases } from "@/services/media-phrases-import.service"
import { importSourceWords } from "@/services/source-words-import.service"
import { WORDS_CSV_NAME } from "@/services/import-config"
import type { ActionResponse, FolderCheckResult, ImportSummary } from "@/services/types"
import { resolveImportFolder } from "@/services/folder-path"
import { setSourceImageFromFile } from "@/services/source-image.service"

const GENERIC = "مشکلی پیش آمد؛ دوباره تلاش کنید"
const isId = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0

async function requireAdmin() {
    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()
    if (!user) return { error: "لطفاً دوباره وارد شوید" } as const
    if (user.app_metadata?.role !== "admin") return { error: "دسترسی لازم را ندارید" } as const
    return { supabase } as const
}

// فقط نام فایل داخل پوشه؛ جلوگیری از path traversal
function resolveInFolder(folder: string, fileName: string) {
    const resolved = resolveImportFolder(folder)
    if (!resolved.ok || typeof fileName !== "string" || path.basename(fileName) !== fileName) {
        throw new Error("invalid path")
    }
    return path.join(resolved.dir, fileName)
}

// گام 2: بررسی پوشه
export async function checkImportFolder(sourceId: number, folder: string): Promise<ActionResponse<FolderCheckResult>> {
    if (!isId(sourceId) || typeof folder !== "string") return { ok: false, error: "درخواست نامعتبر است" }
    const auth = await requireAdmin()
    if ("error" in auth) return { ok: false, error: auth.error }
    try {
        return { ok: true, data: await checkFolder(folder) }
    } catch {
        return { ok: false, error: GENERIC }
    }
}

// گام 3: تصویر منبع
export async function importSourceImageStep(
    sourceId: number,
    folder: string,
    fileName: string
): Promise<ActionResponse<null>> {
    if (!isId(sourceId)) return { ok: false, error: "درخواست نامعتبر است" }
    const auth = await requireAdmin()
    if ("error" in auth) return { ok: false, error: auth.error }
    try {
        return await setSourceImageFromFile(auth.supabase, sourceId, resolveInFolder(folder, fileName))
    } catch {
        return { ok: false, error: GENERIC }
    }
}

// گام ۴: ایجاد رکورد مدیا + آپلود فایل + thumbnail (یک فایل در هر فراخوانی)
export async function importMediaFile(
    sourceId: number,
    folder: string,
    fileName: string,
    imageFileName: string | null = null
): Promise<ActionResponse<CreateMediaResult>> {
    if (!isId(sourceId)) return { ok: false, error: "درخواست نامعتبر است" }
    const auth = await requireAdmin()
    if ("error" in auth) return { ok: false, error: auth.error }
    try {
        const data = await createMediaFromFile(auth.supabase, {
            sourceId,
            filePath: resolveInFolder(folder, fileName),
            thumbnailImagePath: imageFileName ? resolveInFolder(folder, imageFileName) : null,
        })
        return { ok: true, data }
    } catch {
        return { ok: false, error: GENERIC }
    }
}

// گام 5: ایمپورت جملات یک مدیا
export async function importMediaPhrasesStep(
    mediaName: string,
    folder: string,
    csvFileName: string
): Promise<ActionResponse<ImportSummary>> {
    const auth = await requireAdmin()
    if ("error" in auth) return { ok: false, error: auth.error }
    try {
        return { ok: true, data: await importMediaPhrases(auth.supabase, mediaName, resolveInFolder(folder, csvFileName)) }
    } catch {
        return { ok: false, error: GENERIC }
    }
}

// گام 6: ایمپورت واژه‌ها و اتصال به مدیاها
export async function importWordsStep(sourceId: number, folder: string): Promise<ActionResponse<ImportSummary>> {
    if (!isId(sourceId)) return { ok: false, error: "درخواست نامعتبر است" }
    const auth = await requireAdmin()
    if ("error" in auth) return { ok: false, error: auth.error }
    try {
        return { ok: true, data: await importSourceWords(auth.supabase, sourceId, resolveInFolder(folder, WORDS_CSV_NAME)) }
    } catch {
        return { ok: false, error: GENERIC }
    }
}

// پایان فرآیند: فقط یک‌بار revalidate تا وسط کار صفحه رفرش نشود
export async function finishImport(sourceId: number): Promise<void> {
    if (!isId(sourceId)) return
    revalidatePath(`/sources/${sourceId}`, "layout")
    revalidatePath("/sources")
    revalidatePath("/media")
}