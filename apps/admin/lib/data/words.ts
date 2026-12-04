import "server-only"
import { createClient } from "@/lib/supabase/server"

export type WordSource = {
  id: number
  title: string
  collectionTitle: string | null
  example: string | null
  exampleFa: string | null
}

export type WordListRow = {
  id: number
  en: string
  fa: string
  sense: string | null
  level: number
  sourceCount: number
  sources: WordSource[]
}

export type WordsPageData = {
  rows: WordListRow[]
  total: number
  page: number
  pageSize: number
  sources: { id: number; title: string }[]
}

export type WordDetail = Omit<WordListRow, "sourceCount"> & { sources: WordSource[] }

const PAGE_SIZES = [25, 50, 100, 200]
const SORT_COLUMNS: Record<string, string> = {
  en: "en",
  fa: "fa",
  sense: "sense",
  level: "level",
  sourceCount: "source_count",
}

export async function getWordsPage(input: {
  page?: number
  pageSize?: number
  sort?: string
  direction?: string
  query?: string
  level?: string
  sourceId?: string
}): Promise<WordsPageData> {
  const pageSize = PAGE_SIZES.includes(Number(input.pageSize)) ? Number(input.pageSize) : 50
  const page = Math.max(1, Math.floor(Number(input.page) || 1))
  const sort = SORT_COLUMNS[input.sort ?? ""] ? input.sort! : "en"
  const direction = input.direction === "desc" ? "desc" : "asc"
  const query = (input.query ?? "").trim().slice(0, 120)
  const parsedLevel = Number(input.level)
  const level = Number.isInteger(parsedLevel) && parsedLevel >= 1 && parsedLevel <= 6 ? parsedLevel : null
  const parsedSourceId = Number(input.sourceId)
  const sourceId = Number.isInteger(parsedSourceId) && parsedSourceId > 0 ? parsedSourceId : null

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("list_admin_words", {
    p_page: page,
    p_page_size: pageSize,
    p_sort: sort,
    p_direction: direction,
    p_query: query || null,
    p_level: level,
    p_source_id: sourceId,
  })
  if (error) throw new Error(error.message)

  const result = (data ?? {}) as {
    total?: number
    page?: number
    page_size?: number
    sources?: { id: number; title: string }[]
    rows?: {
      id: number
      en: string
      fa: string
      sense: string | null
      level: number
      source_count: number
      sources: WordSource[] | null
    }[]
  }

  return {
    total: Number(result.total ?? 0),
    page: Number(result.page ?? page),
    pageSize: Number(result.page_size ?? pageSize),
    sources: result.sources ?? [],
    rows: (result.rows ?? []).map((row) => ({
      id: row.id,
      en: row.en,
      fa: row.fa,
      sense: row.sense,
      level: row.level,
      sourceCount: Number(row.source_count ?? 0),
      sources: row.sources ?? [],
    })),
  }
}

export async function getWordDetail(id: number): Promise<WordDetail | null> {
  if (!Number.isInteger(id) || id <= 0) return null
  const supabase = await createClient()
  const { data: word, error: wordError } = await supabase
    .from("words")
    .select("id, en, fa, sense, level")
    .eq("id", id)
    .eq("deleted", false)
    .maybeSingle()
  if (wordError || !word) return null
  const { data: links, error: linksError } = await supabase
    .from("source_words")
    .select("example, example_fa, sources!inner(id, title, collections(title))")
    .eq("word_id", id)
    .eq("deleted", false)
    .eq("sources.deleted", false)
  if (linksError) return null
  type RawLink = { example: string | null; example_fa: string | null; sources: { id: number; title: string; collections: { title: string } | { title: string }[] | null } }
  const sources = ((links ?? []) as unknown as RawLink[]).map((link) => {
    const collection = Array.isArray(link.sources.collections) ? link.sources.collections[0] : link.sources.collections
    return { id: link.sources.id, title: link.sources.title, collectionTitle: collection?.title ?? null, example: link.example, exampleFa: link.example_fa }
  })
  return { ...(word as Omit<WordDetail, "sources">), sources }
}
