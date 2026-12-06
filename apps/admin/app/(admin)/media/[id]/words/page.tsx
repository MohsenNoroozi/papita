import { notFound } from "next/navigation"

import { MediaWordsList } from "@/components/media/media-words-list"
import { getMedia } from "@/lib/data/media"
import { createClient } from "@/lib/supabase/server"

type SourceWord = {
    word_id: number
    position: number
    example: string | null
    example_fa: string | null
    words: { id: number; en: string; fa: string; level: number; sense: string | null } | null
}

export default async function MediaWordsPage({ params }: { params: Promise<{ id: string }> }) {
    const mediaId = Number((await params).id)
    if (!Number.isInteger(mediaId) || mediaId <= 0) notFound()

    const media = await getMedia(mediaId)
    if (!media) notFound()

    const supabase = await createClient()
    const [{ data: sourceWords, error: sourceError }, { data: mediaWords, error: mediaError }] = await Promise.all([
        supabase.from("source_words")
            .select("word_id, position, example, example_fa, words(id, en, fa, level, sense)")
            .eq("source_id", media.sourceId).eq("deleted", false)
            .order("position", { ascending: true }),
        supabase.from("media_words").select("word_id").eq("media_id", mediaId),
    ])

    if (sourceError || mediaError) {
        console.log('sourceError', sourceError)
        console.log('mediaError', mediaError)
        return <div dir="rtl" className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">دریافت واژه‌های مدیا با خطا روبه‌رو شد. صفحه را تازه‌سازی کنید.</div>
    }

    const selectedIds = new Set((mediaWords ?? []).map((item) => item.word_id))
    const words = ((sourceWords ?? []) as unknown as SourceWord[])
        .filter((item) => item.words)
        .map((item) => ({
            id: item.words!.id,
            en: item.words!.en,
            fa: item.words!.fa,
            example: item.example,
            exampleFa: item.example_fa,
            level: item.words!.level,
            sense: item.words!.sense,
            selected: selectedIds.has(item.word_id),
        }))

    return <MediaWordsList mediaId={mediaId} words={words} />
}
