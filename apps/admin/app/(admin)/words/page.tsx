import type { Metadata } from "next"
import { Suspense } from "react"
import { WordsTable } from "@/components/words/words-table"
import { getWordsPage } from "@/lib/data/words"

export const metadata: Metadata = { title: "واژه‌ها" }

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function WordsPage({ searchParams }: { searchParams: SearchParams }) {
    const params = await searchParams
    const value = (key: string) => typeof params[key] === "string" ? params[key] as string : undefined
    const initial = await getWordsPage({
        page: Number(value("page") ?? 1),
        pageSize: Number(value("pageSize") ?? 50),
        sort: value("sort") ?? "en",
        direction: value("direction") ?? "asc",
        query: value("q"),
        level: value("level"),
        sourceId: value("source"),
    })

    return (
        <section className="flex h-[calc(100vh-75px)] min-h-0 flex-col gap-5 overflow-hidden py-6">
            <header className="shrink-0 space-y-1">
                <h1 className="text-2xl font-bold">کلمات</h1>
            </header>
            <div className="min-h-0 flex-1"><Suspense fallback={null}><WordsTable initial={initial} /></Suspense></div>
        </section>
    )
}
