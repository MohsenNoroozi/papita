import { notFound } from "next/navigation"
import { getCollection } from "@/lib/data/collection-details"
import { CollectionSettings } from "./settings-form"

export default async function CollectionSettingsPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    const collectionId = Number(id)
    if (!Number.isSafeInteger(collectionId) || collectionId <= 0) notFound()
    const collection = await getCollection(collectionId)
    if (!collection) notFound()
    return <CollectionSettings id={collection.id} title={collection.title} imageUrl={collection.image_url} />
}
