import { getSourceWordsPage, SOURCE_WORDS_PAGE_SIZES } from "@/lib/data/sources"
import { SourceWordsTable } from "@/components/sources/source-words-table"

export default async function SourceWordsPage({ params, searchParams }: {
    params: Promise<{ id: string }>
    searchParams: Promise<{ page?: string | string[]; pageSize?: string | string[]; q?: string | string[] }>
}) {
    const { id } = await params
    const queryParams = await searchParams
    const sourceId = Number(id)
    const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value
    const rawPageSize = Number(first(queryParams.pageSize))
    const pageData = await getSourceWordsPage({
        sourceId,
        page: Number(first(queryParams.page)),
        pageSize: SOURCE_WORDS_PAGE_SIZES.includes(rawPageSize as (typeof SOURCE_WORDS_PAGE_SIZES)[number]) ? rawPageSize : 50,
        query: first(queryParams.q),
    })

    return <SourceWordsTable sourceId={sourceId} {...pageData} query={first(queryParams.q) ?? ""} />
}
