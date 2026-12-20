"use client"

import { useCallback, useEffect, useState, useTransition } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ArrowUpDownIcon, Delete02Icon, Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CellEditor, LEVELS } from "@/components/sources/cell-editor"
import { ConfirmDialog } from "@/components/sources/confirm-dialog"
import { MergeWordsDialog } from "@/components/words/merge-words-dialog"
import type { WordDetail, WordListRow, WordsPageData } from "@/lib/data/words"
import { deleteGlobalWord, loadGlobalWordDetail, removeGlobalWordFromSource, updateGlobalWord } from "@/app/(admin)/words/actions"

const nf = new Intl.NumberFormat("fa-IR")
type SortKey = "en" | "fa" | "sense" | "level" | "sourceCount"
type Props = { initial: WordsPageData }

export function WordsTable({ initial }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()
  const [query, setQuery] = useState(searchParams.get("q") ?? "")
  const [queryRevision, setQueryRevision] = useState(0)
  const committedQueryRevision = useState({ value: 0 })[0]
  const [detail, setDetail] = useState<WordDetail | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [removedSources, setRemovedSources] = useState<Record<number, number[]>>({})
  const [mergeTarget, setMergeTarget] = useState<WordListRow | null>(null)
  const rows = initial.rows.map((row) => ({
    ...row,
    sourceCount: Math.max(0, row.sourceCount - (removedSources[row.id]?.length ?? 0)),
  }))
  useEffect(() => {
    if (committedQueryRevision.value === queryRevision) return
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams.toString())
      if (query.trim()) next.set("q", query.trim())
      else next.delete("q")
      next.delete("page")
      const current = searchParams.toString()
      committedQueryRevision.value = queryRevision
      if (next.toString() !== current) startTransition(() => router.replace(`${pathname}?${next.toString()}`))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [queryRevision, query, pathname, router, searchParams, committedQueryRevision])

  const params = searchParams
  const page = Number(params.get("page") ?? 1)
  const pageSize = Number(params.get("pageSize") ?? initial.pageSize)
  const sort = (params.get("sort") ?? "en") as SortKey
  const direction = params.get("direction") === "desc" ? "desc" : "asc"
  const selectedLevel = params.get("level") ?? "all"
  const selectedSource = params.get("source") ?? "all"
  const pageCount = Math.max(1, Math.ceil(initial.total / pageSize))

  const navigate = useCallback((changes: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(changes)) {
      if (value == null || value === "") next.delete(key)
      else next.set(key, value)
    }
    const queryString = next.toString()
    startTransition(() => router.push(queryString ? `${pathname}?${queryString}` : pathname))
  }, [pathname, router, searchParams])

  async function openWord(row: WordListRow) {
    setDetailOpen(true)
    setLoadingDetail(true)
    try {
      const loaded = await loadGlobalWordDetail(row.id)
      setDetail(loaded)
    } catch {
      toast.error("بارگذاری مشخصات واژه ناموفق بود")
      setDetailOpen(false)
    } finally {
      setLoadingDetail(false)
    }
  }

  async function removeSource(sourceId: number) {
    if (!detail) return
    const res = await removeGlobalWordFromSource(sourceId, detail.id)
    if (!res.ok) return toast.error(res.error)
    toast.success("واژه از منبع حذف شد")
    setDetail((current) => current ? { ...current, sources: current.sources.filter((source) => source.id !== sourceId) } : current)
    setRemovedSources((current) => ({ ...current, [detail.id]: [...(current[detail.id] ?? []), sourceId] }))
    router.refresh()
  }

  const columns = [
    { key: "en" as SortKey, label: "واژه انگلیسی", dir: "ltr" as const },
    { key: "fa" as SortKey, label: "معنی", dir: "rtl" as const },
    { key: "sense" as SortKey, label: "زمینه", dir: "ltr" as const },
    { key: "level" as SortKey, label: "سطح", dir: "ltr" as const },
    { key: "sourceCount" as SortKey, label: "تعداد منابع", dir: "rtl" as const },
  ]

  function edit(row: WordListRow, patch: Partial<{ en: string; fa: string; sense: string; level: string }>) {
    return updateGlobalWord(row.id, patch)
  }

  return (
    <Card className="h-full min-h-0 shadow-none">
      <CardContent className="flex h-full min-h-0 flex-col gap-4">
        <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
          <div className="space-y-1.5">
            <div className="relative w-72 max-w-full">
              <HugeiconsIcon icon={Search01Icon} size={18} className="pointer-events-none absolute inset-s-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="words-query" type="search" placeholder="واژه، معنی یا sense..." className="ps-10" value={query} onChange={(event) => { setQuery(event.target.value); setQueryRevision((revision) => revision + 1) }} />
            </div>
          </div>
          <div className="flex items-end gap-3">
            <div className="space-y-1.5">
              <Select value={selectedLevel} onValueChange={(value) => navigate({ level: value === "all" ? null : value, page: null })}>
                <SelectTrigger className="w-32"><SelectValue>{selectedLevel === "all" ? "همهٔ سطوح" : LEVELS[Number(selectedLevel) - 1] ?? "همهٔ سطوح"}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">همهٔ سطوح</SelectItem>
                  {LEVELS.map((level, index) => <SelectItem key={level} value={String(index + 1)}>{level}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Select value={selectedSource} onValueChange={(value) => navigate({ source: value === "all" ? null : value, page: null })}>
                <SelectTrigger className="w-48"><SelectValue>{selectedSource === "all" ? "همهٔ منابع" : initial.sources.find((source) => String(source.id) === selectedSource)?.title ?? "همهٔ منابع"}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">همهٔ منابع</SelectItem>
                  {initial.sources.map((source) => <SelectItem key={source.id} value={String(source.id)}>{source.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          <Table className="min-w-[720px] table-fixed">
            <TableHeader className="sticky top-0 z-10 bg-card"><TableRow>
              <TableHead className="w-16 text-center">شناسه</TableHead>
              {columns.map(({key, label}) =>
                <TableHead key={key} className={`text-center ${key === "level" || key === "sourceCount" ? "w-32" : ""}`}>
                  <button type="button" className="inline-flex items-center gap-1 font-medium hover:text-foreground" onClick={() => navigate({sort: key, direction: sort === key && direction === "asc" ? "desc" : "asc", page: null})}>
                    {label}
                    <HugeiconsIcon icon={ArrowUpDownIcon} size={14} className={sort === key ? "text-brand-deep" : "text-muted-foreground"} aria-hidden="true"/>
                    <span className="sr-only">{sort === key ? (direction === "asc" ? "صعودی" : "نزولی") : ""}</span>
                  </button>
                </TableHead>
              )}
              <TableHead className="w-28 text-center">عملیات</TableHead>
            </TableRow></TableHeader>
            <TableBody>
                {rows.length ? rows.map(row => <TableRow key={row.id}>
                  <TableCell className="w-16 text-center text-muted-foreground">{row.id}</TableCell>
                  <TableCell><button type="button" dir="ltr" title={row.en} className="block w-full truncate text-start font-semibold hover:text-brand-deep" onClick={() => void openWord(row)}>{row.en}</button></TableCell>
                  <TableCell><CellEditor title="معنی" fields={[{ name: "fa", label: "معنی فارسی", value: row.fa, required: true }]} onSave={(values) => edit(row, { fa: values.fa })}><span title={row.fa} className="block truncate">{row.fa}</span></CellEditor></TableCell>
                  <TableCell className="text-center">
                    <CellEditor className="text-left" title="زمینه" fields={[{ name: "sense", label: "زمینه", value: row.sense ?? "", dir: "ltr" }]} onSave={(values) => edit(row, { sense: values.sense })}>{row.sense ? <span dir="ltr" title={row.sense} className="block truncate">{row.sense}</span> : ''}</CellEditor></TableCell>
                  <TableCell className="w-16 text-center">
                    <CellEditor className="text-center" title="سطح" fields={[{ name: "level", label: "سطح", value: String(row.level), type: "level" }]} onSave={(values) => edit(row, { level: values.level })}>
                      <Badge variant="secondary" dir="ltr">{LEVELS[row.level - 1]}</Badge>
                    </CellEditor>
                  </TableCell>
                  <TableCell className="w-16 text-center"><Button type="button" variant="ghost" className="w-full min-w-0 truncate px-1" onClick={() => void openWord(row)}>{nf.format(row.sourceCount)}</Button></TableCell>
                  <TableCell className="w-28 text-center">
                    <div className="flex items-center justify-center">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setMergeTarget(row)}>ادغام</Button>
                      <ConfirmDialog title="حذف کامل واژه" description={`«${row.en}» از دیتابیس و همهٔ منابع حذف می‌شود.`} confirmLabel="حذف کامل" onConfirm={async () => { const result = await deleteGlobalWord(row.id); if (!result.ok) return toast.error(result.error); toast.success("واژه حذف شد"); router.refresh() }} trigger={<Button type="button" variant="ghost" size="icon-sm" aria-label={`حذف کامل ${row.en}`}><HugeiconsIcon icon={Delete02Icon} size={17} className="text-destructive" aria-hidden="true" /></Button>} />
                    </div>
                  </TableCell>
                </TableRow>) : <TableRow><TableCell colSpan={7} className="h-28 text-center text-muted-foreground">{pending ? "در حال بارگذاری..." : "واژه‌ای پیدا نشد"}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">{nf.format(initial.total)} واژه · صفحه {nf.format(page)} از {nf.format(pageCount)}</span>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="words-page-size" className="whitespace-nowrap">تعداد در صفحه</Label>
              <Select value={String(pageSize)} onValueChange={(value) => navigate({ pageSize: value, page: null })}>
                <SelectTrigger id="words-page-size" className="w-24"><SelectValue /></SelectTrigger>
                <SelectContent>{[25, 50, 100, 200].map((size) => <SelectItem key={size} value={String(size)}>{nf.format(size)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1 || pending} onClick={() => navigate({ page: String(page - 1) })}>قبلی</Button>
              {Array.from({ length: Math.min(pageCount, 5) }, (_, index) => {
                const start = Math.max(1, Math.min(page - 2, pageCount - 4))
                const number = start + index
                return <Button key={number} variant={page === number ? "default" : "outline"} size="icon-sm" aria-current={page === number ? "page" : undefined} disabled={pending} onClick={() => navigate({ page: String(number) })}>{nf.format(number)}</Button>
              })}
              <Button variant="outline" size="sm" disabled={page >= pageCount || pending} onClick={() => navigate({ page: String(page + 1) })}>بعدی</Button>
            </div>
          </div>
        </div>
      </CardContent>

      <MergeWordsDialog key={mergeTarget?.id ?? "closed"} target={mergeTarget} onClose={() => setMergeTarget(null)} onMerged={() => router.refresh()} />
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{loadingDetail ? "در حال بارگذاری..." : detail?.en ?? "مشخصات واژه"}</DialogTitle>
            <DialogDescription>مشخصات واژه و منبع‌هایی که این واژه در آن‌ها ثبت شده است.</DialogDescription>
          </DialogHeader>
          {detail && <div className="space-y-5">
            <div className="grid gap-3 rounded-2xl bg-muted/50 p-4 sm:grid-cols-2">
              <div><span className="text-xs text-muted-foreground">واژه انگلیسی</span><div dir="ltr" className="mt-1 font-medium">{detail.en}</div></div>
              <div><span className="text-xs text-muted-foreground">معنی</span><div className="mt-1 font-medium">{detail.fa}</div></div>
              <div><span className="text-xs text-muted-foreground">زمینه</span><div dir="ltr" className="mt-1">{detail.sense || "—"}</div></div>
              <div><span className="text-xs text-muted-foreground">سطح</span><div className="mt-1"><Badge variant="secondary" dir="ltr">{LEVELS[detail.level - 1]}</Badge></div></div>
            </div>
            <div className="flex items-center justify-between"><h3 className="font-semibold">منابع</h3><span className="text-sm text-muted-foreground">{nf.format(detail.sources.length)} منبع</span></div>
            {detail.sources.length ? <div className="space-y-2">{detail.sources.map((source) => <div key={source.id} className="flex items-center justify-between gap-3 rounded-xl border p-3">
              <div className="min-w-0">
                <a href={`/sources/${source.id}`} target="_blank" rel="noreferrer" className="font-medium text-brand-deep hover:underline">{source.title}</a>
                {source.collectionTitle && <div className="text-xs text-muted-foreground">{source.collectionTitle}</div>}
                {source.example && <div dir="ltr" className="mt-1 truncate text-sm">{source.example}</div>}
                {source.exampleFa && <div className="truncate text-xs text-muted-foreground">{source.exampleFa}</div>}
              </div>
              <ConfirmDialog title="حذف واژه از منبع" description={`«${detail.en}» از منبع «${source.title}» حذف می‌شود.`} confirmLabel="حذف" onConfirm={() => removeSource(source.id)} trigger={<Button type="button" size="sm" variant="outline" className="shrink-0 text-destructive">حذف از منبع</Button>} />
            </div>)}</div> : <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">این واژه در هیچ منبع فعالی نیست.</p>}
          </div>}
        </DialogContent>
      </Dialog>
    </Card>
  )
}
