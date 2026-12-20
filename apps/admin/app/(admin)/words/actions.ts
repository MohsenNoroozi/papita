"use server"

import { revalidatePath } from "next/cache"
import { updateWord, type ActionResult } from "@/app/(admin)/sources/[id]/actions"
import { getWordDetail, getWordsPage, type WordDetail, type WordListRow } from "@/lib/data/words"
import { createClient } from "@/lib/supabase/server"

export async function loadGlobalWordDetail(wordId: number): Promise<WordDetail | null> {
  if (!Number.isInteger(wordId) || wordId <= 0) return null
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  return getWordDetail(wordId)
}

export async function updateGlobalWord(
  wordId: number,
  patch: Partial<{ en: string; fa: string; sense: string; level: string }>
): Promise<ActionResult> {
  if (!Number.isInteger(wordId) || wordId <= 0) return { ok: false, error: "درخواست نامعتبر است" }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "لطفاً دوباره وارد شوید" }
  const result = await updateWord(0, wordId, patch)
  if (result.ok) revalidatePath("/words")
  return result
}

export async function removeGlobalWordFromSource(sourceId: number, wordId: number): Promise<ActionResult> {
  if (!Number.isInteger(sourceId) || sourceId <= 0 || !Number.isInteger(wordId) || wordId <= 0) {
    return { ok: false, error: "درخواست نامعتبر است" }
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "لطفاً دوباره وارد شوید" }
  const { data, error } = await supabase.from("source_words")
    .update({ deleted: true })
    .eq("source_id", sourceId)
    .eq("word_id", wordId)
    .eq("deleted", false)
    .select("word_id")
  if (error) return { ok: false, error: error.code === "42501" ? "دسترسی لازم را ندارید" : "مشکلی پیش آمد؛ دوباره تلاش کنید" }
  if (!data?.length) return { ok: false, error: "این واژه دیگر در منبع وجود ندارد" }
  revalidatePath(`/sources/${sourceId}`, "layout")
  revalidatePath("/sources")
  revalidatePath("/words")
  return { ok: true }
}

export async function deleteGlobalWord(wordId: number): Promise<ActionResult> {
  if (!Number.isInteger(wordId) || wordId <= 0) return { ok: false, error: "درخواست نامعتبر است" }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "لطفاً دوباره وارد شوید" }
  const { error } = await supabase.rpc("delete_word_completely", { p_id: wordId })
  if (error) {
    if (error.code === "P0002") return { ok: false, error: "واژه پیدا نشد" }
    return { ok: false, error: error.code === "42501" ? "دسترسی لازم را ندارید" : "مشکلی پیش آمد؛ دوباره تلاش کنید" }
  }
  revalidatePath("/words")
  revalidatePath("/sources")
  return { ok: true }
}

export async function searchMergeWords(query: string): Promise<WordListRow[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || typeof query !== "string" || !query.trim()) return []
  return (await getWordsPage({ query: query.slice(0, 120), pageSize: 25 })).rows
}

export async function mergeGlobalWords(targetId: number, sourceId: number): Promise<ActionResult> {
  if (!Number.isSafeInteger(targetId) || !Number.isSafeInteger(sourceId) ||
      targetId <= 0 || sourceId <= 0 || targetId === sourceId) {
    return { ok: false, error: "درخواست نامعتبر است" }
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "لطفاً دوباره وارد شوید" }
  const { error } = await supabase.rpc("merge_words", { p_target_id: targetId, p_source_id: sourceId })
  if (error) {
    if (error.code === "P0002") return { ok: false, error: "یکی از واژه‌ها پیدا نشد" }
    return { ok: false, error: error.code === "42501" ? "دسترسی لازم را ندارید" : "ادغام انجام نشد؛ دوباره تلاش کنید" }
  }
  revalidatePath("/words")
  revalidatePath("/sources", "layout")
  revalidatePath("/media", "layout")
  return { ok: true }
}
