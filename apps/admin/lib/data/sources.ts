import "server-only"
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import { SOURCE_WORDS_PAGE_SIZES } from "@/lib/source-words-pagination"
export { SOURCE_WORDS_PAGE_SIZES } from "@/lib/source-words-pagination"

export type SourceDetail = {
  id: number
  title: string
  imageUrl: string | null
  collectionId: number | null
  collectionTitle: string | null
  wordCount: number
}

export type CollectionOption = { id: number; title: string }

export type SourceWordRow = {
  wordId: number
  en: string
  fa: string
  sense: string | null
  level: number
  example: string | null
  exampleFa: string | null
  updatedAt: string // ISO؛ دیرتر از بین words و source_words
}

export type SourceWordsPage = {
  rows: SourceWordRow[]
  total: number
  page: number
  pageSize: number
}

// cache() باعث می‌شود layout و page در یک درخواست فقط یک‌بار کوئری بزنند
export const getSource = cache(async (id: number): Promise<SourceDetail | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase
      .from("sources")
      .select("id, title, image_url, collection_id, collections(id, title), source_words(count)")
      .eq("id", id)
      .eq("deleted", false)
      .eq("source_words.deleted", false)
      .maybeSingle()

  if (error || !data) return null
  const row = data as unknown as {
    id: number
    title: string
    image_url: string | null
    collection_id: number | null
    collections: { id: number; title: string } | { id: number; title: string }[] | null
    source_words: { count: number }[]
  }
  const collection = Array.isArray(row.collections) ? row.collections[0] : row.collections

  return {
    id: row.id,
    title: row.title,
    imageUrl: row.image_url,
    collectionId: row.collection_id,
    collectionTitle: collection?.title ?? null,
    wordCount: row.source_words?.[0]?.count ?? 0,
  }
})

export const getCollections = cache(async (): Promise<CollectionOption[]> => {
  const supabase = await createClient()
  const { data } = await supabase.from("collections").select("id, title").order("id")
  return (data ?? []) as CollectionOption[]
})

export async function getSourceWordsPage(input: {
  sourceId: number
  page?: number
  pageSize?: number
  query?: string
}): Promise<SourceWordsPage> {
  const pageSize = SOURCE_WORDS_PAGE_SIZES.includes(Number(input.pageSize) as (typeof SOURCE_WORDS_PAGE_SIZES)[number])
    ? Number(input.pageSize)
    : 50
  const requestedPage = Math.max(1, Math.floor(Number(input.page) || 1))
  const query = (input.query ?? "").trim().slice(0, 120)
  const supabase = await createClient()
  let countQuery = supabase
    .from("source_words")
    .select("word_id, words!inner(en, fa, sense)", { count: "exact", head: true })
    .eq("source_id", input.sourceId)
    .eq("deleted", false)
    .eq("words.deleted", false)
  if (query) {
    const escaped = query.replace(/[\\%_]/g, "\\$&")
    countQuery = countQuery.or(`en.ilike.%${escaped}%,fa.ilike.%${escaped}%,sense.ilike.%${escaped}%`, { referencedTable: "words" })
  }
  const { count, error: countError } = await countQuery
  if (countError) throw new Error(`شمارش واژه‌های منبع ناموفق بود: ${countError.message}`)
  const total = count ?? 0
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)))
  let rowsQuery = supabase
      .from("source_words")
      .select("position, example, example_fa, updated_at, words!inner(id, en, sense, fa, level, updated_at)")
    .eq("source_id", input.sourceId)
    .eq("deleted", false)
    .eq("words.deleted", false)
    .order("position")
    .order("word_id")
    .range((page - 1) * pageSize, page * pageSize - 1)
  if (query) {
    const escaped = query.replace(/[\\%_]/g, "\\$&")
    rowsQuery = rowsQuery.or(`en.ilike.%${escaped}%,fa.ilike.%${escaped}%,sense.ilike.%${escaped}%`, { referencedTable: "words" })
  }
  const { data, error } = await rowsQuery

  if (error) throw new Error(`دریافت واژه‌های منبع ناموفق بود: ${error.message}`)

  type Raw = {
    example: string | null
    example_fa: string | null
    updated_at: string
    words: { id: number; en: string; sense: string | null; fa: string; level: number; updated_at: string }
  }
  const rows = ((data ?? []) as unknown as Raw[]).map((r) => ({
    wordId: r.words.id,
    en: r.words.en,
    fa: r.words.fa,
    sense: r.words.sense,
    level: r.words.level,
    example: r.example,
    exampleFa: r.example_fa,
    updatedAt: r.updated_at > r.words.updated_at ? r.updated_at : r.words.updated_at,
  }))
  return { rows, total, page, pageSize }
}

export type MediaType = "audio" | "video"

export type MediaItem = {
  id: number
  sourceId: number
  type: MediaType
  title: string
  description: string | null
  thumbnailUrl: string | null
  storagePath: string | null
  position: number
  phraseCount: number
}

type MediaRaw = {
  id: number
  source_id: number
  type: string
  name: string
  title: string
  description: string | null
  thumbnail_url: string | null
  storage_path: string | null
  position: number
  phrases: { count: number }[] | null
}

const MEDIA_COLUMNS =
    "id, source_id, type, name, title, description, thumbnail_url, storage_path, position, phrases(count)"

const toMedia = (r: MediaRaw): MediaItem => ({
  id: r.id,
  sourceId: r.source_id,
  type: r.type === "audio" ? "audio" : "video",
  title: r.title,
  description: r.description,
  thumbnailUrl: r.thumbnail_url,
  storagePath: r.storage_path,
  position: r.position,
  phraseCount: r.phrases?.[0]?.count ?? 0,
})

export async function getSourceMedia(sourceId: number): Promise<MediaItem[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
      .from("media")
      .select(`${MEDIA_COLUMNS}, active_phrases:phrases(count)`)
      .eq("source_id", sourceId)
      .is("deleted_at", null)
      .is("active_phrases.deleted_at", null)
      .order("position")
      .order("id")

  if (error) throw new Error(`دریافت مدیاهای منبع ${sourceId} ناموفق بود: ${error.message}`)
  return ((data ?? []) as unknown as (MediaRaw & { active_phrases: { count: number }[] | null })[])
      .map((row) => ({
          ...toMedia(row),
          phraseCount: row.active_phrases?.[0]?.count ?? 0,
      }))
}

export const getMedia = cache(async (sourceId: number, mediaId: number): Promise<MediaItem | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase
      .from("media")
      .select(MEDIA_COLUMNS)
      .eq("id", mediaId)
      .eq("source_id", sourceId)
      .is("deleted_at", null)
      .is("phrases.deleted_at", null)
      .maybeSingle()

  if (error || !data) return null
  return toMedia(data as unknown as MediaRaw)
})
