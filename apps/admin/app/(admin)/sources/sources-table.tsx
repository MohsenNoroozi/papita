"use client"

import { useId, useMemo, useOptimistic, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, DragDropVerticalIcon, Search01Icon } from "@hugeicons/core-free-icons"
import {
    DndContext,
    KeyboardSensor,
    PointerSensor,
    closestCenter,
    useSensor,
    useSensors,
    type DragEndEvent,
} from "@dnd-kit/core"
import { restrictToVerticalAxis } from "@dnd-kit/modifiers"
import {
    SortableContext,
    arrayMove,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { SourceAvatar } from "@/components/users/source-avatar"
import { AddSourceDialog } from "./add-source-dialog"
import { reorderSources } from "./actions"

export type SourceRow = {
    id: number
    title: string
    imageUrl: string | null
    collectionId: number | null
    collectionTitle: string | null
    wordCount: number
}

export type CollectionOption = { id: number; title: string }

const nf = new Intl.NumberFormat("fa-IR")

function SortableSourceRow({source, rank, dragDisabled, onOpen, collectionTitle}: {
    source: SourceRow
    rank: number
    dragDisabled: boolean
    collectionTitle: string
    onOpen: () => void
}) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
        useSortable({ id: source.id, disabled: dragDisabled })

    return (
        <TableRow
            ref={setNodeRef}
            style={{ transform: CSS.Translate.toString(transform), transition }}
            className={cn("cursor-pointer", isDragging && "relative z-10 bg-muted shadow-md")}
            onClick={onOpen}
        >
            <TableCell className="w-10 ps-2">
                <button
                    type="button"
                    ref={setActivatorNodeRef}
                    disabled={dragDisabled}
                    aria-label={`جابه‌جایی ${source.title}`}
                    onClick={(e) => e.stopPropagation()}
                    className="mx-auto flex size-8 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40"
                    {...attributes}
                    {...listeners}
                >
                    <HugeiconsIcon icon={DragDropVerticalIcon} size={18} aria-hidden="true" />
                </button>
            </TableCell>
            <TableCell className="w-20 text-muted-foreground text-center">{nf.format(rank)}</TableCell>
            <TableCell className="font-medium">
                <Link
                    href={`/sources/${source.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="hover:underline"
                >
                    <span className="flex items-center gap-3"><SourceAvatar src={source.imageUrl} className="size-9" />{source.title}</span>
                </Link>
            </TableCell>
            <TableCell className="truncate text-muted-foreground">{collectionTitle}</TableCell>
            <TableCell className="w-36 text-center">{nf.format(source.wordCount)}</TableCell>
        </TableRow>
    )
}

export function SourcesTable({sources, collections}: {
    sources: SourceRow[]
    collections: CollectionOption[]
}) {
    const router = useRouter()
    const dndId = useId() // جلوگیری از hydration mismatch در aria-describedby
    const [, startTransition] = useTransition()

    // پیش‌فرض: نمایش همهٔ مجموعه‌ها
    const [collectionId, setCollectionId] = useState("all")
    const [query, setQuery] = useState("")
    const [addOpen, setAddOpen] = useState(false)
    const [page, setPage] = useState(1)
    const [pageSize, setPageSize] = useState(50)

    // نمایش آنی ترتیب جدید؛ بعد از پایان action، داده‌ی سرور (revalidate شده) جایگزین می‌شود
    // و اگر action شکست بخورد خودبه‌خود به ترتیب قبلی برمی‌گردد
    const [optimistic, applyOrder] = useOptimistic(sources, (state, next: SourceRow[]) => {
        const collection = next[0]?.collectionId
        let index = 0
        return state.map((source) => source.collectionId === collection ? next[index++] ?? source : source)
    })

    const inCollection = useMemo(
        () => collectionId === "all" ? optimistic : optimistic.filter((s) => String(s.collectionId) === collectionId),
        [optimistic, collectionId]
    )

    const q = query.trim().toLowerCase()
    const rows = useMemo(() => {
        // شماره ردیف جایگاه واقعی در مجموعه است و با جستجو تغییر نمی‌کند
        const ranked = inCollection.map((s, i) => ({ source: s, rank: i + 1 }))
        return q ? ranked.filter(({ source }) => source.title.toLowerCase().includes(q)) : ranked
    }, [inCollection, q])

    const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
    const currentPage = Math.min(page, pageCount)
    const pagedRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)

    // هنگام جستجو لیست ناقص است و جابه‌جایی معنی ندارد
    const dragDisabled = q !== "" || collectionId === "all"

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    )

    function handleDragEnd({ active, over }: DragEndEvent) {
        if (!over || active.id === over.id) return
        const from = inCollection.findIndex((s) => s.id === active.id)
        const to = inCollection.findIndex((s) => s.id === over.id)
        if (from < 0 || to < 0) return

        const next = arrayMove(inCollection, from, to)
        startTransition(async () => {
            applyOrder(next)
            if (collectionId === "all") return
            const res = await reorderSources(
                Number(collectionId),
                next.map((s) => s.id)
            )
            if (!res.ok) toast.error(res.error)
        })
    }

    const collectionItems = [{ value: "all", label: "همه" }, ...collections.map((c) => ({ value: String(c.id), label: c.title }))]

    return (
        <div className="flex h-full min-h-0 flex-col gap-4">
            <div className="flex shrink-0 items-center justify-between gap-3">
                <h1 className="text-2xl font-bold">منابع</h1>
                <Button onClick={() => setAddOpen(true)}>
                    <HugeiconsIcon icon={Add01Icon} size={18} aria-hidden="true" />
                    منبع جدید
                </Button>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                <Select
                    items={collectionItems}
                    value={collectionId}
                    onValueChange={(v) => { setCollectionId(v ?? "all"); setPage(1) }}
                >
                    <SelectTrigger aria-label="مجموعه" className="w-full sm:w-64">
                        <SelectValue placeholder="انتخاب مجموعه" />
                    </SelectTrigger>
                    <SelectContent>
                        {collectionItems.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                                {item.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <div className="relative w-full sm:max-w-xs">
                    <HugeiconsIcon
                        icon={Search01Icon}
                        size={18}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-s-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                        type="search"
                        placeholder="جستجوی منبع..."
                        aria-label="جستجوی منبع"
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setPage(1) }}
                        className="ps-10"
                    />
                </div>
            </div>

            {collectionId === "all" || q !== "" ? (
                <p className="shrink-0 text-sm text-muted-foreground">
                    برای تغییر ترتیب، یک مجموعه را انتخاب کنید و جستجو را پاک کنید.
                </p>
            ) : null}

            <div className="min-h-0 flex-1 overflow-auto rounded-2xl border">
                <DndContext
                    id={dndId}
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    modifiers={[restrictToVerticalAxis]}
                    onDragEnd={handleDragEnd}
                >
                    <table className="w-full table-fixed caption-bottom text-sm">
                        <TableHeader className="sticky top-0 z-10 bg-background">
                            <TableRow>
                                <TableHead className="w-12 text-center"><span className="sr-only">جابه‌جایی</span></TableHead>
                                <TableHead className="w-20 text-center">ردیف</TableHead>
                                <TableHead>عنوان</TableHead>
                                <TableHead className="w-44">مجموعه</TableHead>
                                <TableHead className="w-36 text-center">تعداد کلمات</TableHead>
                            </TableRow>
                        </TableHeader>

                        <TableBody>
                            {rows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                                        {q ? "منبعی با این جستجو پیدا نشد" : "منبعی برای نمایش وجود ندارد"}
                                    </TableCell>
                                </TableRow>
                            ) : (
                                <SortableContext
                                    items={pagedRows.map(({ source }) => source.id)}
                                    strategy={verticalListSortingStrategy}
                                >
                                    {pagedRows.map(({ source, rank }) => (
                                        <SortableSourceRow
                                            key={source.id}
                                            source={source}
                                            rank={rank}
                                            dragDisabled={dragDisabled}
                                            collectionTitle={source.collectionTitle ?? "—"}
                                            onOpen={() => router.push(`/sources/${source.id}`)}
                                        />
                                    ))}
                                </SortableContext>
                            )}
                        </TableBody>
                    </table>
                </DndContext>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                <span>صفحه {nf.format(currentPage)} از {nf.format(pageCount)} ({nf.format(rows.length)} منبع)</span>
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                        <span>تعداد در صفحه</span>
                        <Select
                            value={String(pageSize)}
                            onValueChange={(value) => {
                                const size = Number(value)
                                if ([10, 25, 50, 100].includes(size)) {
                                    setPageSize(size)
                                    setPage(1)
                                }
                            }}
                        >
                            <SelectTrigger aria-label="تعداد منابع در صفحه" className="w-24">
                                <SelectValue>{nf.format(pageSize)}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                                {[10, 25, 50, 100].map((size) => (
                                    <SelectItem key={size} value={String(size)}>{nf.format(size)}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>قبلی</Button>
                    <Button variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>بعدی</Button>
                    </div>
                </div>
            </div>

            <AddSourceDialog
                open={addOpen}
                onOpenChange={setAddOpen}
                collections={collections}
                defaultCollectionId={collectionId === "all" ? String(collections.at(-1)?.id ?? "") : collectionId}
            />
        </div>
    )
}
