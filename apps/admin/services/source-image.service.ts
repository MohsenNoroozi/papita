import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { AVATAR_BUCKET, AVATAR_MAX_BYTES, avatarPath } from "@/lib/avatar"
import { createSquareJpeg } from "./image.service"
import type { ServiceResult } from "./types"

// منطق مشابه uploadSourceImage؛ با کلاینت ادمینِ واردشده (policy: avatars_admin_all)
export async function setSourceImageFromFile(
    supabase: SupabaseClient,
    sourceId: number,
    imagePath: string
): Promise<ServiceResult<null>> {
    const jpeg = await createSquareJpeg(imagePath)
    if (!jpeg.ok) return jpeg
    if (jpeg.data.length > AVATAR_MAX_BYTES) return { ok: false, error: "حجم تصویر زیاد است" }

    const { data: current } = await supabase
        .from("sources")
        .select("image_url")
        .eq("id", sourceId)
        .eq("deleted", false)
        .maybeSingle()
    if (!current) return { ok: false, error: "منبع پیدا نشد" }

    const bucket = supabase.storage.from(AVATAR_BUCKET)
    const path = `sources/${sourceId}/${Date.now()}.jpg`
    const { error: uploadError } = await bucket.upload(path, jpeg.data, {
        contentType: "image/jpeg",
        cacheControl: "31536000",
    })
    if (uploadError) return { ok: false, error: "آپلود تصویر منبع ناموفق بود" }

    const { data, error } = await supabase.from("sources").update({ image_url: path }).eq("id", sourceId).select("id")
    if (error || !data?.length) {
        await bucket.remove([path])
        return { ok: false, error: "ثبت تصویر منبع ناموفق بود" }
    }

    const old = avatarPath(current.image_url)
    if (old && old !== path && old.startsWith(`sources/${sourceId}/`)) await bucket.remove([old])
    return { ok: true, data: null }
}