"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"

export type MediaWordActionResult = { ok: true } | { ok: false; error: string }

export async function setMediaWord(mediaId: number, wordId: number, selected: boolean): Promise<MediaWordActionResult> {
    if (!Number.isSafeInteger(mediaId) || mediaId <= 0 || !Number.isSafeInteger(wordId) || wordId <= 0 || typeof selected !== "boolean") {
        return { ok: false, error: "اطلاعات واژه نامعتبر است" }
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: "لطفاً دوباره وارد شوید" }

    if (selected) {
        const { error } = await supabase.from("media_words").upsert({ media_id: mediaId, word_id: wordId }, { onConflict: "media_id,word_id", ignoreDuplicates: true })
        if (error) return { ok: false, error: error.code === "42501" ? "دسترسی لازم را ندارید" : "ذخیره واژه انجام نشد" }
    } else {
        const { error } = await supabase.from("media_words").delete().eq("media_id", mediaId).eq("word_id", wordId)
        if (error) return { ok: false, error: error.code === "42501" ? "دسترسی لازم را ندارید" : "حذف واژه انجام نشد" }
    }

    revalidatePath(`/media/${mediaId}/words`)
    return { ok: true }
}

export async function setMediaWords(mediaId: number, wordIds: number[], selected: boolean): Promise<MediaWordActionResult> {
    if (!Number.isSafeInteger(mediaId) || mediaId <= 0 || !Array.isArray(wordIds) || wordIds.some((id) => !Number.isSafeInteger(id) || id <= 0) || typeof selected !== "boolean") {
        return { ok: false, error: "اطلاعات واژه‌ها نامعتبر است" }
    }
    if (wordIds.length === 0) return { ok: true }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: "لطفاً دوباره وارد شوید" }

    if (selected) {
        const { error } = await supabase.from("media_words").upsert(
            wordIds.map((word_id) => ({ media_id: mediaId, word_id })),
            { onConflict: "media_id,word_id", ignoreDuplicates: true },
        )
        if (error) return { ok: false, error: error.code === "42501" ? "دسترسی لازم را ندارید" : "ذخیره واژه‌ها انجام نشد" }
    } else {
        const { error } = await supabase.from("media_words").delete().eq("media_id", mediaId).in("word_id", wordIds)
        if (error) return { ok: false, error: error.code === "42501" ? "دسترسی لازم را ندارید" : "حذف واژه‌ها انجام نشد" }
    }

    revalidatePath(`/media/${mediaId}/words`)
    return { ok: true }
}
