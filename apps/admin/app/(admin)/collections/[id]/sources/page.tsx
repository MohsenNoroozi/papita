import { notFound } from "next/navigation"
import { getCollection, getCollectionSources } from "@/lib/data/collection-details"
import { CollectionSources } from "./sources-list"

export default async function CollectionSourcesPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    const collectionId = Number(id)
    if (!Number.isSafeInteger(collectionId) || collectionId <= 0 || !await getCollection(collectionId)) notFound()
    const sources = await getCollectionSources(collectionId)
    return <CollectionSources id={collectionId} sources={sources.map((s) => ({
        id: s.id, title: s.title, imageUrl: s.image_url, wordCount: s.source_words?.[0]?.count ?? 0,
    }))} />
}
