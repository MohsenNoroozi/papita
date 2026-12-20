"use client"

import { useRef, useState, useTransition, type ChangeEvent, type DragEvent, type KeyboardEvent } from "react"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import { Camera01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { SourceAvatar } from "@/components/users/source-avatar"
import { removeCollectionImage, uploadCollectionImage } from "@/app/(admin)/collections/actions"
import { cn } from "@/lib/utils"

const SIZE = 512

async function toSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("canvas")
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
  bitmap.close()
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("encode")), "image/jpeg", 0.85))
}

export function CollectionImageCard({ collectionId, imageUrl }: { collectionId: number; imageUrl: string | null }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [pending, startTransition] = useTransition()

  function upload(file?: File) {
    if (!file || pending) return
    if (!file.type.startsWith("image/")) return void toast.error("فایل انتخاب‌شده تصویر نیست")
    startTransition(async () => {
      let blob: Blob
      try { blob = await toSquareJpeg(file) } catch { toast.error("پردازش تصویر ناموفق بود"); return }
      if (blob.size > 2 * 1024 * 1024) { toast.error("حجم تصویر زیاد است (حداکثر ۲ مگابایت)"); return }
      const body = new FormData()
      body.append("file", blob, "collection.jpg")
      const res = await uploadCollectionImage(collectionId, body)
      if (res.ok) toast.success("تصویر مجموعه به‌روز شد")
      else toast.error(res.error)
    })
  }

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    upload(file)
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    upload(e.dataTransfer.files[0])
  }

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputRef.current?.click() }
  }

  function remove() {
    startTransition(async () => {
      const res = await removeCollectionImage(collectionId)
      if (res.ok) toast.success("تصویر مجموعه حذف شد")
      else toast.error(res.error)
    })
  }

  return (
    <Card className="w-full shadow-none lg:w-[300px]">
      <CardHeader><CardTitle>تصویر مجموعه</CardTitle></CardHeader>
      <CardContent className="flex flex-col items-center gap-4">
        <input ref={inputRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={handleChange} />
        <div
          role="button" tabIndex={pending ? -1 : 0} aria-disabled={pending}
          aria-label="برای آپلود تصویر کلیک کنید یا تصویر را اینجا رها کنید"
          onClick={() => !pending && inputRef.current?.click()} onKeyDown={handleKeyDown}
          onDragEnter={(e) => { e.preventDefault(); if (!pending) setDragging(true) }} onDragOver={(e) => e.preventDefault()}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) }} onDrop={handleDrop}
          className={cn("group relative cursor-pointer rounded-2xl border-2 border-dashed p-2 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/30", dragging ? "border-brand-deep bg-brand-deep/5" : "hover:bg-muted/50", pending && "pointer-events-none opacity-60")}
        >
          <SourceAvatar src={imageUrl} className="size-40 rounded-xl" />
          <span className="absolute inset-2 flex items-center justify-center rounded-xl bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <HugeiconsIcon icon={Camera01Icon} size={32} aria-hidden="true" />
          </span>
        </div>
        <p className="text-center text-xs text-muted-foreground">{pending ? "در حال ذخیره..." : dragging ? "تصویر را رها کنید" : "برای آپلود کلیک کنید یا تصویر را اینجا بکشید"}</p>
        <div className="flex w-full gap-2">
          <Button type="button" className="min-w-0 flex-1 bg-brand-deep" disabled={pending} onClick={() => inputRef.current?.click()}>{imageUrl ? "جایگزینی" : "آپلود تصویر"}</Button>
          <Button type="button" variant="destructive" className="min-w-0 flex-1" disabled={pending || !imageUrl} onClick={remove}>حذف تصویر</Button>
        </div>
      </CardContent>
    </Card>
  )
}


