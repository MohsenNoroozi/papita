import { createClient } from "@/lib/supabase/server"
import { SourcesTable, type CollectionOption, type SourceRow } from "./sources-table"

export default async function SourcesPage() {
    const supabase = await createClient()

    const [sourcesRes, collectionsRes] = await Promise.all([
        supabase
            .from("sources")
            .select("id, title, image_url, collection_id, collections(title), source_words(count)")
            .eq("deleted", false)
            .eq("source_words.deleted", false)
            .order("position")
            .order("id"),
        supabase
            .from("collections")
            .select("id, title")
            .eq("deleted", false)
            .order("id"),
    ])

    if (sourcesRes.error) throw new Error(sourcesRes.error.message)
    if (collectionsRes.error) throw new Error(collectionsRes.error.message)

    const sources: SourceRow[] = (sourcesRes.data as unknown as {
        id: number
        title: string
        image_url: string | null
        collection_id: number | null
        collections: { title: string } | { title: string }[] | null
        source_words: { count: number }[] | null
    }[]).map((s) => ({
        id: s.id,
        title: s.title,
        imageUrl: s.image_url,
        collectionId: s.collection_id,
        collectionTitle: Array.isArray(s.collections) ? s.collections[0]?.title ?? null : s.collections?.title ?? null,
        wordCount: s.source_words?.[0]?.count ?? 0,
    }))

    const collections: CollectionOption[] = collectionsRes.data

    return (
        <div className="h-full min-h-0 p-1">
            <SourcesTable sources={sources} collections={collections} />
        </div>
    )
}
