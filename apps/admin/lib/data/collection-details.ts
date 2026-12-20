import { cache } from "react"
import { createClient } from "@/lib/supabase/server"

export const getCollection = cache(async (id: number) => {
    const supabase = await createClient()
    const { data, error } = await supabase.from("collections")
        .select("id, title, image_url").eq("id", id).eq("deleted", false).maybeSingle()
    if (error) throw new Error(error.message)
    return data
})

export const getCollectionSources = cache(async (id: number) => {
    const supabase = await createClient()
    const { data, error } = await supabase.from("sources")
        .select("id, title, image_url, position, source_words(count)")
        .eq("collection_id", id).eq("deleted", false).eq("source_words.deleted", false)
        .order("position").order("id")
    if (error) throw new Error(error.message)
    return data as unknown as {
        id: number; title: string; image_url: string | null; position: number
        source_words: { count: number }[] | null
    }[]
})
