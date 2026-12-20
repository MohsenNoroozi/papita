"use client"

import { useState, useTransition, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { Add01Icon, Image01Icon, Search01Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { resolveAvatarUrl } from "@/lib/avatar"
import type { CollectionCard } from "@/lib/data/collections"
import { createCollection } from "./actions"

const numberFormat = new Intl.NumberFormat("fa-IR")

function CollectionImage({ url: rawUrl }: { url: string | null }) {
    const url = resolveAvatarUrl(rawUrl)
    const [failedUrl, setFailedUrl] = useState<string | null>(null)
    return (
        <div className="flex aspect-[16/9] items-center justify-center overflow-hidden bg-muted text-muted-foreground">
            {url && failedUrl !== url ? (
                // External image URLs are provided by the collection record.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt="" className="size-full object-cover" onError={() => setFailedUrl(url)} />
            ) : <HugeiconsIcon icon={Image01Icon} size={38} aria-hidden="true" />}
        </div>
    )
}

export function CollectionsGrid({ collections }: { collections: CollectionCard[] }) {
    const router = useRouter()
    const [query, setQuery] = useState("")
    const [open, setOpen] = useState(false)
    const [title, setTitle] = useState("")
    const [error, setError] = useState<string | null>(null)
    const [pending, startTransition] = useTransition()
    const filtered = collections.filter((item) =>
        item.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
    )

    function changeOpen(next: boolean) {
        if (pending) return
        if (next) {
            setTitle("")
            setError(null)
        }
        setOpen(next)
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError(null)
        startTransition(async () => {
            try {
                const result = await createCollection(title)
                if (!result.ok) {
                    setError(result.error)
                    return
                }
                setOpen(false)
                router.push(`/collections/${result.id}`)
            } catch {
                setError("ثبت مجموعه انجام نشد؛ دوباره تلاش کنید")
            }
        })
    }

    return (
        <div className="flex h-full min-h-0 flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl font-bold">مجموعه‌ها</h1>
                <Button onClick={() => changeOpen(true)}>
                    <HugeiconsIcon icon={Add01Icon} size={18} />
                    مجموعه جدید
                </Button>
            </div>
            <div className="relative w-full max-w-md">
                <HugeiconsIcon icon={Search01Icon} size={18} className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                    aria-label="جستجوی مجموعه"
                    placeholder="جستجوی مجموعه..."
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    className="ps-10"
                />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pb-4">
                {filtered.length ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {filtered.map((item) => (
                            <Link key={item.id} href={`/collections/${item.id}`} className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2">
                                <Card className="gap-0 overflow-hidden py-0 transition-shadow hover:shadow-md">
                                    <CollectionImage url={item.imageUrl} />
                                    <div className="space-y-1 p-4">
                                        <h2 dir="auto" className="truncate text-lg font-bold">{item.title}</h2>
                                        <p className="text-sm text-muted-foreground">{numberFormat.format(item.sourceCount)} منبع</p>
                                    </div>
                                </Card>
                            </Link>
                        ))}
                    </div>
                ) : (
                    <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
                        {query.trim() ? "مجموعه‌ای با این جستجو پیدا نشد." : "هنوز مجموعه‌ای ساخته نشده است."}
                    </p>
                )}
            </div>
            <Dialog open={open} onOpenChange={changeOpen}>
                <DialogContent>
                    <form onSubmit={submit} className="space-y-5">
                        <DialogHeader>
                            <DialogTitle>مجموعه جدید</DialogTitle>
                            <DialogDescription>عنوان مجموعه را وارد کنید.</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-2">
                            <Label htmlFor="collection-title">عنوان مجموعه</Label>
                            <Input id="collection-title" autoFocus required maxLength={200} value={title}
                                onChange={(event) => setTitle(event.target.value)} aria-invalid={!!error} />
                            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                        </div>
                        <DialogFooter>
                            <Button type="submit" disabled={pending || !title.trim()}>{pending ? "صبر کنید..." : "ساخت مجموعه"}</Button>
                            <Button type="button" variant="outline" disabled={pending} onClick={() => changeOpen(false)}>انصراف</Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    )
}

