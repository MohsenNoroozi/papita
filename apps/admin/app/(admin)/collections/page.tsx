import { getCollections } from "@/lib/data/collections"
import { CollectionsGrid } from "./collections-grid"

export default async function CollectionsPage() {
    const collections = await getCollections()
    return <CollectionsGrid collections={collections} />
}
