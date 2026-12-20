"use client"

import { useId, useOptimistic, useTransition } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import { DragDropVerticalIcon } from "@hugeicons/core-free-icons"
import {
    DndContext, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core"
import { restrictToVerticalAxis } from "@dnd-kit/modifiers"
import {
    SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SourceAvatar } from "@/components/users/source-avatar"
import { cn } from "@/lib/utils"
import { reorderCollectionSources } from "../../actions"

type Source = { id: number; title: string; imageUrl: string | null; wordCount: number }
const numberFormat = new Intl.NumberFormat("fa-IR")

function SourceRow({ source, rank, disabled }: { source: Source; rank: number; disabled: boolean }) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
        useSortable({ id: source.id, disabled })
    return (
        <TableRow ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}
            className={cn(isDragging && "relative z-10 bg-muted shadow-md")}>
            <TableCell className="w-12">
                <button type="button" ref={setActivatorNodeRef} disabled={disabled}
                    aria-label={`جابه‌جایی ${source.title}`} {...attributes} {...listeners}
                    className="flex size-8 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40">
                    <HugeiconsIcon icon={DragDropVerticalIcon} size={18} />
                </button>
            </TableCell>
            <TableCell className="w-20 text-center text-muted-foreground">{numberFormat.format(rank)}</TableCell>
            <TableCell>
                <Link href={`/sources/${source.id}`} className="flex items-center gap-3 font-medium hover:underline">
                    <SourceAvatar src={source.imageUrl} className="size-9" />{source.title}
                </Link>
            </TableCell>
            <TableCell className="w-36 text-center">{numberFormat.format(source.wordCount)}</TableCell>
        </TableRow>
    )
}

export function CollectionSources({ id, sources }: { id: number; sources: Source[] }) {
    const contextId = useId()
    const [pending, startTransition] = useTransition()
    const [ordered, setOrdered] = useOptimistic(sources, (_current, next: Source[]) => next)
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    )
    function handleDragEnd({ active, over }: DragEndEvent) {
        if (!over || active.id === over.id || pending) return
        const from = ordered.findIndex((source) => source.id === active.id)
        const to = ordered.findIndex((source) => source.id === over.id)
        if (from < 0 || to < 0) return
        const next = arrayMove(ordered, from, to)
        startTransition(async () => {
            setOrdered(next)
            try {
                const result = await reorderCollectionSources(id, next.map((source) => source.id))
                if (!result.ok) toast.error(result.error)
            } catch {
                toast.error("ذخیره ترتیب انجام نشد")
            }
        })
    }
    return (
        <section className="flex h-full min-h-0 flex-col gap-4 pb-4">
            <h2 className="shrink-0 text-xl font-bold">منابع مجموعه</h2>
            {ordered.length ? (
                <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border bg-card [&_[data-slot=table-container]]:h-full [&_[data-slot=table-container]]:overflow-auto">
                    <DndContext id={contextId} sensors={sensors} collisionDetection={closestCenter}
                        modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
                        <SortableContext items={ordered.map((source) => source.id)} strategy={verticalListSortingStrategy}>
                            <Table>
                                <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:border-b [&_th]:bg-card"><TableRow>
                                    <TableHead className="w-12"><span className="sr-only">جابه‌جایی</span></TableHead>
                                    <TableHead className="w-20 text-center">ردیف</TableHead>
                                    <TableHead>عنوان</TableHead>
                                    <TableHead className="w-36 text-center">تعداد کلمات</TableHead>
                                </TableRow></TableHeader>
                                <TableBody>{ordered.map((source, index) => (
                                    <SourceRow key={source.id} source={source} rank={index + 1} disabled={pending} />
                                ))}</TableBody>
                            </Table>
                        </SortableContext>
                    </DndContext>
                </div>
            ) : <p className="rounded-xl border border-dashed p-6 text-muted-foreground">هنوز منبعی در این مجموعه نیست.</p>}
        </section>
    )
}

