"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { mergeGlobalWords, searchMergeWords } from "@/app/(admin)/words/actions"
import type { WordListRow } from "@/lib/data/words"

export function MergeWordsDialog({ target, onClose, onMerged }: {
  target: WordListRow | null
  onClose: () => void
  onMerged: () => void
}) {
  const [query, setQuery] = useState(target?.en ?? "")
  const [results, setResults] = useState<WordListRow[] | null>(null)
  const [source, setSource] = useState<WordListRow | null>(null)
  const [busy, setBusy] = useState(false)

  function close() {
    if (busy) return
    setQuery("")
    setResults(null)
    setSource(null)
    onClose()
  }

  async function search() {
    if (!query.trim() || busy) return
    setBusy(true)
    try {
      setResults(await searchMergeWords(query))
    } catch {
      toast.error("جستجوی واژه‌ها ناموفق بود")
    } finally {
      setBusy(false)
    }
  }

  async function merge() {
    if (!target || !source || busy) return
    setBusy(true)
    try {
      const result = await mergeGlobalWords(target.id, source.id)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setQuery("")
      setResults(null)
      setSource(null)
      onClose()
      onMerged()
      toast.success("واژه‌ها ادغام شدند")
    } catch {
      toast.error("ادغام انجام نشد؛ دوباره تلاش کنید")
    } finally {
      setBusy(false)
    }
  }

  return <Dialog open={!!target} onOpenChange={(open) => { if (!open) close() }}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>ادغام واژه‌ها</DialogTitle>
        <DialogDescription>واژه «{target?.en}» باقی می‌ماند. واژه دوم پس از انتقال ارتباط‌ها برای همیشه حذف می‌شود.</DialogDescription>
      </DialogHeader>
      {source ? <div className="space-y-4">
        <p>ارتباط‌های «{source.en}» (شناسه {source.id}) به «{target?.en}» (شناسه {target?.id}) منتقل و واژه دوم حذف شود؟</p>
        <div className="flex gap-2">
          <Button variant="destructive" disabled={busy} onClick={() => void merge()}>{busy ? "در حال ادغام..." : "تأیید ادغام"}</Button>
          <Button variant="outline" disabled={busy} onClick={() => setSource(null)}>بازگشت</Button>
        </div>
      </div> : <div className="space-y-3">
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void search() }}>
          <Input value={query} onChange={(event) => { setQuery(event.target.value); setResults(null) }} placeholder="جستجوی واژه دوم" disabled={busy} />
          <Button type="submit" disabled={busy || !query.trim()}>جستجو</Button>
        </form>
        {results && <div className="max-h-64 space-y-1 overflow-y-auto">
          {results.filter((row) => row.id !== target?.id).length === 0
            ? <p className="text-sm text-muted-foreground">واژه دیگری پیدا نشد</p>
            : results.filter((row) => row.id !== target?.id).map((row) =>
              <Button key={row.id} variant="outline" className="h-auto w-full justify-start whitespace-normal" onClick={() => setSource(row)}>
                <span dir="ltr">{row.en}</span> · {row.fa} · {row.sense || "—"} · {row.id}
              </Button>)}
        </div>}
      </div>}
    </DialogContent>
  </Dialog>
}
