import { notFound } from "next/navigation"
import Link from "next/link"
import { getCollection, getCollectionSources } from "@/lib/data/collection-details"
import { SourceAvatar } from "@/components/users/source-avatar"
import { Card } from "@/components/ui/card"
import { CollectionTabs } from "./tabs"

export default async function CollectionLayout({ children, params }: {
    children: React.ReactNode; params: Promise<{ id: string }>
}) {
    const { id } = await params
    const collectionId = Number(id)
    if (!Number.isSafeInteger(collectionId) || collectionId <= 0) notFound()
    const [collection, sources] = await Promise.all([getCollection(collectionId), getCollectionSources(collectionId)])
    if (!collection) notFound()
    return (
        <div className="flex h-full min-h-0 flex-col gap-4">
            <div className="shrink-0">
                <Link href="/collections" className="text-sm text-brand-deep hover:underline">مجموعه‌ها</Link>
                <h1 className="mt-1 text-xl font-bold">جزئیات مجموعه</h1>
            </div>
            <Card className="shrink-0 gap-0 overflow-hidden py-0 shadow-none">
                <div className="flex items-center gap-5 p-6">
                    <SourceAvatar src={collection.image_url} className="size-20 rounded-2xl" />
                    <div className="space-y-1">
                        <h2 dir="auto" className="text-3xl font-black">{collection.title}</h2>
                        <p className="text-sm text-muted-foreground">{new Intl.NumberFormat("fa-IR").format(sources.length)} منبع</p>
                    </div>
                </div>
                <div className="mx-6"><CollectionTabs id={collectionId} /></div>
            </Card>
            <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
    )
}
