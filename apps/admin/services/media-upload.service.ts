import "server-only"
import { openAsBlob, promises as fs } from "node:fs"
import path from "node:path"
import type { SupabaseClient } from "@supabase/supabase-js"
import { MEDIA_BUCKET } from "@/lib/media"
import { mediaDefinition } from "./import-config"
import { createVideoThumbnail, loadImageThumbnail, type Thumbnail } from "./thumbnail.service"

export type CreateMediaResult = { ok: boolean; mediaId?: number; name: string; errors: string[] }

// اولویت: تصویر هم‌نام ویدئو؛ در نبود یا خطا، اولین فریم ویدئو
async function resolveThumbnail(videoPath: string, imagePath: string | null) {
    const errors: string[] = []
    if (imagePath) {
        const custom = await loadImageThumbnail(imagePath)
        if (custom.ok) return { thumb: custom.data as Thumbnail, errors }
        errors.push(`${custom.error}؛ thumbnail از روی ویدئو ساخته شد`)
    }
    const generated = await createVideoThumbnail(videoPath)
    if (!generated.ok) {
        errors.push(generated.error)
        return { thumb: null, errors }
    }
    return { thumb: generated.data, errors }
}

// مسیر فایل‌ها مثل بقیهٔ اپ: <mediaId>/<kind>-<timestamp>.<ext>
export async function createMediaFromFile(
    supabase: SupabaseClient,
    input: { sourceId: number; filePath: string; thumbnailImagePath?: string | null }
): Promise<CreateMediaResult> {
    const { name, ext } = path.parse(input.filePath)
    const def = mediaDefinition(ext)
    const fail = (error: string): CreateMediaResult => ({ ok: false, name, errors: [error] })

    if (!def) return fail("فرمت فایل پشتیبانی نمی‌شود")
    try {
        if (!(await fs.stat(input.filePath)).isFile()) throw new Error()
    } catch {
        return fail("فایل پیدا نشد")
    }

    const { data: last } = await supabase
        .from("media")
        .select("position")
        .eq("source_id", input.sourceId)
        .is("deleted_at", null)
        .order("position", { ascending: false })
        .limit(1)
        .maybeSingle()

    const { data: row, error: insertError } = await supabase
        .from("media")
        .insert({ source_id: input.sourceId, name, title: name, type: def.type, position: (last?.position ?? 0) + 1 })
        .select("id")
        .single()
    if (insertError) {
        return fail(insertError.code === "23505" ? "مدیایی با این نام از قبل وجود دارد" : "ایجاد رکورد مدیا ناموفق بود")
    }

    const mediaId: number = row.id
    const bucket = supabase.storage.from(MEDIA_BUCKET)
    const filePathInBucket = `${mediaId}/file-${Date.now()}${def.ext}`

    const rollback = async () => {
        await bucket.remove([filePathInBucket])
        await supabase.from("media").delete().eq("id", mediaId)
    }

    // Blob مبتنی بر فایل: کل فایل در حافظه بارگذاری نمی‌شود
    const { error: uploadError } = await bucket.upload(filePathInBucket, await openAsBlob(input.filePath, { type: def.mime }), {
        contentType: def.mime,
        upsert: false,
    })
    if (uploadError) {
        await rollback()
        return fail("آپلود فایل ناموفق بود")
    }

    const { error: pathError } = await supabase.from("media").update({ storage_path: filePathInBucket }).eq("id", mediaId)
    if (pathError) {
        await rollback()
        return fail("ثبت مسیر فایل ناموفق بود")
    }

    const errors: string[] = []
    if (def.type === "video") {
        const { thumb, errors: thumbErrors } = await resolveThumbnail(input.filePath, input.thumbnailImagePath ?? null)
        errors.push(...thumbErrors)

        if (thumb) {
            const thumbPath = `${mediaId}/thumbnail-${Date.now()}.${thumb.extension}`
            const { error } = await bucket.upload(thumbPath, thumb.buffer, { contentType: thumb.contentType })
            if (error) {
                errors.push("آپلود thumbnail ناموفق بود")
            } else {
                const { error: updateError } = await supabase.from("media").update({ thumbnail_url: thumbPath }).eq("id", mediaId)
                if (updateError) {
                    await bucket.remove([thumbPath])
                    errors.push("ثبت thumbnail ناموفق بود")
                }
            }
        }
    }

    return { ok: true, mediaId, name, errors }
}