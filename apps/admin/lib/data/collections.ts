import { createClient } from "@/lib/supabase/server"

export type CollectionCard = {
    id: number
    title: string
    imageUrl: string | null
    sourceCount: number
}

export async function getCollections(): Promise<CollectionCard[]> {
    const supabase = await createClient()
    const { data, error } = await supabase
        .from("collections")
        .select("id, title, image_url, sources(count)")
        .eq("deleted", false)
        .eq("sources.deleted", false)
        .order("id", { ascending: false })

    if (error) throw new Error(error.message)
    return (data as unknown as {
        id: number
        title: string
        image_url: string | null
        sources: { count: number }[] | null
    }[]).map((collection) => ({
        id: collection.id,
        title: collection.title,
        imageUrl: collection.image_url,
        sourceCount: collection.sources?.[0]?.count ?? 0,
    }))
}
