"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { AVATAR_BUCKET, AVATAR_MAX_BYTES, avatarPath } from "@/lib/avatar"
import { reorderSources } from "../sources/actions"
import { createClient } from "@/lib/supabase/server"

export async function createCollection(title: string): Promise<
    { ok: true; id: number } | { ok: false; error: string }
> {
    if (typeof title !== "string" || !title.trim()) {
        return { ok: false, error: "عنوان مجموعه را وارد کنید" }
    }
    const normalizedTitle = title.trim()
    if (normalizedTitle.length > 200) return { ok: false, error: "عنوان مجموعه خیلی طولانی است" }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: "ابتدا وارد شوید" }

    const { data, error } = await supabase
        .from("collections")
        .insert({ title: normalizedTitle })
        .select("id")
        .single()

    if (error) return {
        ok: false,
        error: error.code === "42501" ? "دسترسی افزودن مجموعه را ندارید" : "ثبت مجموعه انجام نشد؛ دوباره تلاش کنید",
    }

    revalidatePath("/collections")
    revalidatePath("/sources")
    return { ok: true, id: data.id }
}

export async function updateCollection(id: number, title: string) {
    if (!Number.isSafeInteger(id) || id <= 0 || typeof title !== "string" || !title.trim() || title.trim().length > 200)
        return { ok: false as const, error: "عنوان مجموعه نامعتبر است" }
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false as const, error: "ابتدا وارد شوید" }
    const { data, error } = await supabase.from("collections").update({ title: title.trim() })
        .eq("id", id).eq("deleted", false).select("id")
    if (error || !data?.length) return { ok: false as const, error: "ذخیره مجموعه انجام نشد" }
    refreshCollection(id)
    return { ok: true as const }
}

function refreshCollection(id: number) {
    revalidatePath(`/collections/${id}`, "layout")
    revalidatePath("/collections")
    revalidatePath("/sources")
}

export async function reorderCollectionSources(id: number, ids: number[]) {
    const result = await reorderSources(id, ids)
    if (result.ok) refreshCollection(id)
    return result
}

export async function uploadCollectionImage(id: number, form: FormData) {
    if (!Number.isSafeInteger(id) || id <= 0) return { ok: false as const, error: "مجموعه نامعتبر است" }
    const file = form.get("file")
    if (!(file instanceof File) || file.type !== "image/jpeg" || file.size <= 0 || file.size > AVATAR_MAX_BYTES)
        return { ok: false as const, error: "تصویر نامعتبر است" }
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || user.app_metadata?.role !== "admin") return { ok: false as const, error: "دسترسی لازم را ندارید" }
    const { data: current } = await supabase.from("collections").select("image_url").eq("id", id).eq("deleted", false).maybeSingle()
    if (!current) return { ok: false as const, error: "مجموعه پیدا نشد" }
    const bucket = createAdminClient().storage.from(AVATAR_BUCKET)
    const path = `collections/${id}/${Date.now()}.jpg`
    const { error: uploadError } = await bucket.upload(path, Buffer.from(await file.arrayBuffer()), {
        contentType: "image/jpeg", cacheControl: "31536000",
    })
    if (uploadError) return { ok: false as const, error: "آپلود تصویر انجام نشد" }
    const { data, error } = await supabase.from("collections").update({ image_url: path }).eq("id", id).select("id")
    if (error || !data?.length) {
        await bucket.remove([path])
        return { ok: false as const, error: "ثبت تصویر انجام نشد" }
    }
    const old = avatarPath(current.image_url)
    if (old?.startsWith(`collections/${id}/`) && old !== path) await bucket.remove([old])
    refreshCollection(id)
    return { ok: true as const }
}

export async function removeCollectionImage(id: number) {
    if (!Number.isSafeInteger(id) || id <= 0) return { ok: false as const, error: "مجموعه نامعتبر است" }
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || user.app_metadata?.role !== "admin") return { ok: false as const, error: "دسترسی لازم را ندارید" }
    const { data: current } = await supabase.from("collections").select("image_url").eq("id", id).eq("deleted", false).maybeSingle()
    if (!current) return { ok: false as const, error: "مجموعه پیدا نشد" }
    const { data, error } = await supabase.from("collections").update({ image_url: null }).eq("id", id).select("id")
    if (error || !data?.length) return { ok: false as const, error: "حذف تصویر انجام نشد" }
    const old = avatarPath(current.image_url)
    if (old?.startsWith(`collections/${id}/`)) await createAdminClient().storage.from(AVATAR_BUCKET).remove([old])
    refreshCollection(id)
    return { ok: true as const }
}


export async function deleteCollection(id: number) {
    if (!Number.isSafeInteger(id) || id <= 0) return { ok: false as const, error: "مجموعه نامعتبر است" }
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false as const, error: "ابتدا وارد شوید" }
    const { error } = await supabase.rpc("delete_collection", { p_id: id })
    if (error) return {
        ok: false as const,
        error: error.code === "42501" ? "دسترسی لازم را ندارید" :
            error.code === "P0002" ? "مجموعه پیدا نشد" : "حذف مجموعه انجام نشد",
    }
    revalidatePath("/collections")
    revalidatePath("/sources")
    return { ok: true as const }
}
