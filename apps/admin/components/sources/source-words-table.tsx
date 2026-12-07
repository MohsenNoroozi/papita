"use client"

import { cn } from "@/lib/utils"
import { useEffect, useMemo, useState, useTransition } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type Column,
  type ColumnDef,
  type FilterFn,
  type SortingState,
} from "@tanstack/react-table"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowUpDownIcon, Delete02Icon, Search01Icon } from "@hugeicons/core-free-icons"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { CellEditor, LEVELS } from "@/components/sources/cell-editor"
import { ConfirmDialog } from "@/components/sources/confirm-dialog"
import { AddWordDialog } from "@/components/sources/add-word-dialog"
import { ImportWordsDialog } from "@/components/sources/import-words-dialog"
import { removeWord, updateExample, updateWord } from "@/app/(admin)/sources/[id]/actions"
import type { SourceWordRow } from "@/lib/data/sources"
import { SOURCE_WORDS_PAGE_SIZES } from "@/lib/source-words-pagination"

const dateFmt = new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" })
const nf = new Intl.NumberFormat("fa-IR")

// یکسان‌سازی ی/ک عربی و فارسی برای جستجو
const norm = (v: unknown) =>
  String(v ?? "").replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase()

// عرض ثابت ستون‌ها (بقیه فضای باقی‌مانده را تقسیم می‌کنند)
const FIXED_WIDTH: Record<string, string> = {
  index: "w-16",
  level: "w-16",
  sense: "w-32",
  updatedAt: "w-32",
  actions: "w-16",
}

// ستون‌هایی که داده‌شان وسط‌چین است
const CENTERED = new Set(["index", "level", "sense", "updatedAt", "actions"])

const globalFilterFn: FilterFn<SourceWordRow> = (row, _columnId, value) => {
  const q = norm(value).trim()
  if (!q) return true
  const r = row.original
  return [r.en, r.fa, r.sense, r.example, r.exampleFa].some((v) => norm(v).includes(q))
}

function SortHeader({ column, children }: { column: Column<SourceWordRow>; children: string }) {
  const sorted = column.getIsSorted()
  return (
    <button
      type="button"
      onClick={column.getToggleSortingHandler()}
      className="inline-flex items-center gap-1 font-medium hover:text-foreground"
      aria-label={`مرتب‌سازی بر اساس ${children}`}
    >
      {children}
      <HugeiconsIcon
        icon={ArrowUpDownIcon}
        size={14}
        aria-hidden="true"
        className={sorted ? "text-brand-deep" : "text-muted-foreground"}
      />
      <span className="sr-only">{sorted === "asc" ? "صعودی" : sorted === "desc" ? "نزولی" : ""}</span>
    </button>
  )
}

export function SourceWordsTable({ sourceId, rows, total, page, pageSize, query }: {
  sourceId: number
  rows: SourceWordRow[]
  total: number
  page: number
  pageSize: number
  query: string
}) {
  const [sorting, setSorting] = useState<SortingState>([])
  const [globalFilter, setGlobalFilter] = useState(query)
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()
  const pageCount = Math.max(1, Math.ceil(total / pageSize))

  useEffect(() => {
    setGlobalFilter(query)
  }, [query])

  useEffect(() => {
    if (globalFilter === query) return
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString())
      if (globalFilter.trim()) params.set("q", globalFilter.trim())
      else params.delete("q")
      params.delete("page")
      const next = params.toString()
      startTransition(() => router.replace(next ? `${pathname}?${next}` : pathname))
    }, 350)
    return () => window.clearTimeout(timer)
  }, [globalFilter, query, pathname, router, searchParams])

  const navigate = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) params.set(key, value)
      else params.delete(key)
    }
    const next = params.toString()
    startTransition(() => router.push(next ? `${pathname}?${next}` : pathname))
  }

  const columns = useMemo<ColumnDef<SourceWordRow>[]>(
    () => [
      {
        id: "index",
        header: "ردیف",
        enableSorting: false,
        // شمارهٔ ردیف بر اساس ترتیب نمایش فعلی (بعد از جستجو/سورت)
        cell: ({ row, table }) => (
          <span className="text-muted-foreground">
            {nf.format(table.getRowModel().rows.findIndex((r) => r.id === row.id) + 1)}
          </span>
        ),
      },
      {
        id: "en",
        accessorFn: (r) => r.en,
        header: ({ column }) => <SortHeader column={column}>واژه انگلیسی</SortHeader>,
        cell: ({ row: { original: r } }) => (
          <CellEditor
            title="ویرایش واژه انگلیسی"
            fields={[{ name: "en", label: "واژه انگلیسی", value: r.en, dir: "ltr", required: true }]}
            onSave={(v) => updateWord(sourceId, r.wordId, { en: v.en })}
          >
            <span dir="ltr" className="block font-medium">{r.en}</span>
          </CellEditor>
        ),
      },
      {
        id: "fa",
        accessorFn: (r) => r.fa,
        header: ({ column }) => <SortHeader column={column}>ترجمه</SortHeader>,
        cell: ({ row: { original: r } }) => (
          <CellEditor
            title="ویرایش ترجمه"
            fields={[{ name: "fa", label: "ترجمه", value: r.fa, required: true }]}
            onSave={(v) => updateWord(sourceId, r.wordId, { fa: v.fa })}
          >
            {r.fa}
          </CellEditor>
        ),
      },
      {
        id: "example",
        accessorFn: (r) => r.example ?? "",
        header: ({ column }) => <SortHeader column={column}>مثال</SortHeader>,
        cell: ({ row: { original: r } }) => (
          <CellEditor
            title="ویرایش مثال"
            fields={[
              { name: "example", label: "مثال", value: r.example ?? "", dir: "ltr", type: "textarea" },
              { name: "exampleFa", label: "ترجمه مثال", value: r.exampleFa ?? "", type: "textarea" },
            ]}
            onSave={(v) => updateExample(sourceId, r.wordId, { example: v.example, exampleFa: v.exampleFa })}
          >
            {r.example || r.exampleFa ? (
              <>
                <span dir="ltr" className="block text-sm">{r.example}</span>
                <span className="block text-xs text-muted-foreground">{r.exampleFa}</span>
              </>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </CellEditor>
        ),
      },
      {
        id: "level",
        accessorFn: (r) => r.level,
        header: ({ column }) => <SortHeader column={column}>سطح</SortHeader>,
        cell: ({ row: { original: r } }) => (
          <CellEditor
              className="text-center"
            title="ویرایش سطح"
            fields={[{ name: "level", label: "سطح", value: String(r.level), type: "level" }]}
            onSave={(v) => updateWord(sourceId, r.wordId, { level: v.level })}
          >
            <Badge variant="secondary" dir="ltr">{LEVELS[r.level - 1]}</Badge>
          </CellEditor>
        ),
      },
      {
        id: "sense",
        accessorFn: (r) => r.sense ?? "",
        header: ({ column }) => <SortHeader column={column}>sense</SortHeader>,
        cell: ({ row: { original: r } }) => (
          <CellEditor
              className="text-center"
            title="ویرایش زمینه"
            fields={[{ name: "sense", label: "زمینه", value: r.sense ?? "", dir: "ltr" }]}
            onSave={(v) => updateWord(sourceId, r.wordId, { sense: v.sense })}
          >
            {r.sense ? <span dir="ltr">{r.sense}</span> : <span className="text-muted-foreground">—</span>}
          </CellEditor>
        ),
      },
      {
        id: "updatedAt",
        accessorFn: (r) => r.updatedAt,
        header: ({ column }) => <SortHeader column={column}>بروزرسانی</SortHeader>,
        cell: ({ getValue }) => (
          <span dir="ltr" className="text-xs whitespace-nowrap text-muted-foreground">
            {dateFmt.format(new Date(getValue<string>()))}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">عملیات</span>,
        enableSorting: false,
        cell: ({ row: { original: r } }) => (
          <ConfirmDialog
            title="حذف واژه از منبع"
            description={`واژه «${r.en}» از این منبع حذف می‌شود. خودِ واژه در سایر منابع باقی می‌ماند.`}
            confirmLabel="حذف"
            onConfirm={async () => {
              const res = await removeWord(sourceId, r.wordId)
              if (res.ok) toast.success("واژه حذف شد")
              else toast.error(res.error)
            }}
            trigger={
              <Button size="icon-sm" variant="ghost" aria-label={`حذف ${r.en}`}>
                <HugeiconsIcon icon={Delete02Icon} size={18} className="text-destructive" aria-hidden="true" />
              </Button>
            }
          />
        ),
      },
    ],
    [sourceId]
  )

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn,
    getRowId: (r) => String(r.wordId),
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  return (
    <Card className="h-full min-h-0 shadow-none">
      <CardContent className="flex h-full min-h-0 flex-col gap-4">
        <div className="flex shrink-0 flex-wrap items-center justify-between">
          <div className="relative w-full max-w-xs">
            <HugeiconsIcon
              icon={Search01Icon}
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute inset-s-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              placeholder="جستجو در واژه‌ها..."
              aria-label="جستجو در واژه‌ها"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              className="ps-10"
            />
          </div>
          <div className="flex items-center gap-2">
            <ImportWordsDialog sourceId={sourceId} />
            <AddWordDialog sourceId={sourceId} />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          <Table className="table-fixed">
            <TableHeader className="sticky top-0 z-10 bg-card">
              {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((h) => (
                        <TableHead key={h.id} className={cn("h-[36] text-center border", FIXED_WIDTH[h.column.id])}>
                          {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                        </TableHead>
                    ))}
                  </TableRow>
              ))}
            </TableHeader>
            <TableBody>
                {table.getRowModel().rows.length ? (
                  table.getRowModel().rows.map((row) => (
                    <TableRow key={row.id} className="align-top">
                      {row.getVisibleCells().map((cell) => (
                          <TableCell key={cell.id} className={cn(CENTERED.has(cell.column.id) && "text-center", FIXED_WIDTH[cell.column.id], 'border')}>
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                      {query ? "واژه‌ای با این جستجو پیدا نشد" : total ? "واژه‌ای در این صفحه نیست" : "هنوز واژه‌ای به این منبع اضافه نشده است"}
                    </TableCell>
                  </TableRow>
                )}
            </TableBody>
          </Table>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">{nf.format(total)} واژه · صفحه {nf.format(page)} از {nf.format(pageCount)}</span>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="source-words-page-size" className="whitespace-nowrap">تعداد در صفحه</Label>
              <Select value={String(pageSize)} onValueChange={(value) => navigate({ pageSize: value, page: null })}>
                <SelectTrigger id="source-words-page-size" className="w-24"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SOURCE_WORDS_PAGE_SIZES.map((size) => <SelectItem key={size} value={String(size)}>{nf.format(size)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1 || pending} onClick={() => navigate({ page: page > 2 ? String(page - 1) : null })}>قبلی</Button>
              {Array.from({ length: Math.min(pageCount, 5) }, (_, index) => {
                const start = Math.max(1, Math.min(page - 2, pageCount - 4))
                const number = start + index
                return <Button key={number} variant={page === number ? "default" : "outline"} size="icon-sm" aria-current={page === number ? "page" : undefined} disabled={pending} onClick={() => navigate({ page: number === 1 ? null : String(number) })}>{nf.format(number)}</Button>
              })}
              <Button variant="outline" size="sm" disabled={page >= pageCount || pending} onClick={() => navigate({ page: String(page + 1) })}>بعدی</Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
