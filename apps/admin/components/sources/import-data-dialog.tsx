"use client"

import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Folder01Icon, Upload01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
    checkImportFolder,
    finishImport,
    importMediaFile,
    importMediaPhrasesStep,
    importSourceImageStep,
    importWordsStep,
} from "@/app/(admin)/sources/[id]/settings/import-actions"
import type { FolderCheckResult, ImportSummary } from "@/services/types"

type Phase = "input" | "checking" | "confirm" | "running" | "done"
type ErrorLine = { scope: string; row?: number; reason: string }
type Report = {
    image: "uploaded" | "none" | "failed"
    mediaTotal: number
    mediaCreated: number
    phrases: { imported: number; skipped: number }
    words: { imported: number; skipped: number }
    errors: ErrorLine[]
}

const nf = new Intl.NumberFormat("fa-IR")
const MAX_SHOWN_ERRORS = 100
const IMAGE_LABEL: Record<Report["image"], string> = { uploaded: "✓", none: "—", failed: "✗" }

export function ImportDataDialog({ sourceId }: { sourceId: number }) {
    const [open, setOpen] = useState(false)
    const [phase, setPhase] = useState<Phase>("input")
    const [folder, setFolder] = useState("")
    const [error, setError] = useState<string | null>(null)
    const [check, setCheck] = useState<FolderCheckResult | null>(null)
    const [progress, setProgress] = useState({ label: "", done: 0, total: 0 })
    const [report, setReport] = useState<Report | null>(null)

    const busy = phase === "checking" || phase === "running"

    function handleOpenChange(next: boolean) {
        if (busy) return
        setOpen(next)
        if (next) {
            setPhase("input")
            setError(null)
            setCheck(null)
            setReport(null)
        }
    }

    async function handleCheck() {
        if (!folder.trim()) return
        setPhase("checking")
        setError(null)
        const res = await checkImportFolder(sourceId, folder.trim()).catch(() => null)
        if (!res || !res.ok) {
            setError(res?.error ?? "مشکلی پیش آمد؛ دوباره تلاش کنید")
            setPhase("input")
            return
        }
        setCheck(res.data)
        setPhase("confirm")
    }

    async function handleRun() {
        if (!check) return
        const { media, csv, image } = check.data
        const hasWords = csv.some((f) => f.fileName.toLowerCase() === "words.csv")
        const withCsv = media.filter((m) => m.csvFileName)
        const total = (image ? 1 : 0) + media.length + withCsv.length + (hasWords ? 1 : 0)
        let done = 0
        const tick = (label: string) => setProgress({ label, done, total })

        const r: Report = {
            image: "none",
            mediaTotal: media.length,
            mediaCreated: 0,
            phrases: { imported: 0, skipped: 0 },
            words: { imported: 0, skipped: 0 },
            errors: [],
        }
        const addSummaryErrors = (scope: string, s: ImportSummary) =>
            r.errors.push(...s.errors.map((e) => ({ scope, row: e.row, reason: e.reason })))

        setPhase("running")
        const folderPath = folder.trim()
        const created = new Set<string>()

        // گام ۳: تصویر منبع (قبل از ساخت مدیاها)
        if (image) {
            tick(`آپلود تصویر منبع: ${image.fileName}`)
            const res = await importSourceImageStep(sourceId, folderPath, image.fileName).catch(() => null)
            if (res?.ok) {
                r.image = "uploaded"
            } else {
                r.image = "failed"
                r.errors.push({ scope: image.fileName, reason: res?.error ?? "خطای ارتباط با سرور" })
            }
            done++
        }

        // گام ۴: مدیاها
        for (const m of media) {
            tick(`آپلود مدیا: ${m.fileName}`)
            const res = await importMediaFile(sourceId, folderPath, m.fileName, m.imageFileName).catch(() => null)
            if (!res || !res.ok) {
                r.errors.push({ scope: m.fileName, reason: res?.error ?? "خطای ارتباط با سرور" })
            } else {
                if (res.data.ok) {
                    r.mediaCreated++
                    created.add(m.name)
                }
                r.errors.push(...res.data.errors.map((reason) => ({ scope: m.fileName, reason })))
            }
            done++
        }

        // گام ۵: جملات
        for (const m of withCsv) {
            tick(`ایمپورت جملات: ${m.name}`)
            if (!created.has(m.name)) {
                r.errors.push({ scope: m.csvFileName!, reason: "به‌دلیل خطا در ایجاد مدیا، جملات ایمپورت نشد" })
            } else {
                const res = await importMediaPhrasesStep(m.name, folderPath, m.csvFileName!).catch(() => null)
                if (!res || !res.ok) {
                    r.errors.push({ scope: m.csvFileName!, reason: res?.error ?? "خطای ارتباط با سرور" })
                } else {
                    r.phrases.imported += res.data.imported
                    r.phrases.skipped += res.data.skipped
                    addSummaryErrors(m.csvFileName!, res.data)
                }
            }
            done++
        }

        // گام ۶: واژه‌ها
        if (hasWords) {
            tick("ایمپورت واژه‌ها: words.csv")
            const res = await importWordsStep(sourceId, folderPath).catch(() => null)
            if (!res || !res.ok) {
                r.errors.push({ scope: "words.csv", reason: res?.error ?? "خطای ارتباط با سرور" })
            } else {
                r.words = { imported: res.data.imported, skipped: res.data.skipped }
                addSummaryErrors("words.csv", res.data)
            }
            done++
        }

        await finishImport(sourceId).catch(() => undefined)
        setProgress({ label: "پایان", done: total, total })
        setReport(r)
        setPhase("done")
    }

    const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger
                render={
                    <Button className="bg-brand-deep">
                        <HugeiconsIcon icon={Upload01Icon} size={18} aria-hidden="true" />
                        ورود اطلاعات
                    </Button>
                }
            />
            <DialogContent className="sm:max-w-xl" showCloseButton={!busy}>
                <DialogHeader>
                    <DialogTitle>ورود اطلاعات منبع</DialogTitle>
                    <DialogDescription>
                        تصویر منبع (اولین png / jpg)، مدیاها، جملات و واژه‌ها از یک پوشهٔ روی سرور وارد می‌شوند.
                    </DialogDescription>
                </DialogHeader>

                {(phase === "input" || phase === "checking") && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault()
                            void handleCheck()
                        }}
                        className="space-y-6"
                    >
                        <FieldGroup>
                            <Field>
                                <FieldLabel htmlFor="import-folder">آدرس پوشه</FieldLabel>
                                <Input
                                    id="import-folder"
                                    dir="ltr"
                                    autoFocus
                                    placeholder="/data/sources/lesson-01"
                                    value={folder}
                                    disabled={busy}
                                    onChange={(e) => setFolder(e.target.value)}
                                />
                            </Field>
                            <FieldError>{error}</FieldError>
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="submit" className="bg-brand-deep" disabled={!folder.trim() || busy}>
                                {phase === "checking" ? "در حال بررسی..." : "بررسی پوشه"}
                            </Button>
                        </DialogFooter>
                    </form>
                )}

                {phase === "confirm" && check && (
                    <div className="space-y-4">
                        <p className={check.ok ? "text-sm font-medium text-brand-accent" : "text-sm font-medium text-destructive"}>
                            {check.message}
                        </p>
                        {check.problems.length > 0 && (
                            <ul className="max-h-40 list-disc space-y-1 overflow-y-auto rounded-xl border p-3 ps-8 text-sm">
                                {check.problems.map((p) => (
                                    <li key={p}>{p}</li>
                                ))}
                            </ul>
                        )}
                        <p className="text-sm text-muted-foreground">
                            {check.canContinue ? "آیا مایل به ادامهٔ فرآیند هستید؟" : "امکان ادامه وجود ندارد."}
                        </p>
                        <DialogFooter>
                            <Button className="bg-brand-deep" disabled={!check.canContinue} onClick={() => void handleRun()}>
                                ادامه
                            </Button>
                            <Button variant="outline" onClick={() => setPhase("input")}>
                                بازگشت
                            </Button>
                        </DialogFooter>
                    </div>
                )}

                {phase === "running" && (
                    <div className="space-y-3" role="status" aria-live="polite">
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div className="h-full bg-brand-deep transition-all" style={{ width: `${percent}%` }} />
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {nf.format(progress.done)} از {nf.format(progress.total)} — <span dir="auto">{progress.label}</span>
                        </p>
                    </div>
                )}

                {phase === "done" && report && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <Stat label="تصویر منبع" value={IMAGE_LABEL[report.image]} />
                            <Stat label="مدیای ایجاد‌شده" value={`${nf.format(report.mediaCreated)} / ${nf.format(report.mediaTotal)}`} />
                            <Stat label="جملات (ایمپورت / تکراری)" value={`${nf.format(report.phrases.imported)} / ${nf.format(report.phrases.skipped)}`} />
                            <Stat label="واژه‌ها (ایمپورت / تکراری)" value={`${nf.format(report.words.imported)} / ${nf.format(report.words.skipped)}`} />
                        </div>

                        {report.errors.length === 0 ? (
                            <p className="text-sm font-medium text-brand-accent">همهٔ مراحل بدون خطا انجام شد.</p>
                        ) : (
                            <div className="space-y-1.5">
                                <p className="text-sm font-medium text-destructive">{nf.format(report.errors.length)} خطا</p>
                                <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl border p-3 text-sm">
                                    {report.errors.slice(0, MAX_SHOWN_ERRORS).map((e, i) => (
                                        <li key={i}>
                      <span dir="ltr" className="text-muted-foreground">
                        {e.scope}
                          {e.row ? ` #${e.row}` : ""}:
                      </span>{" "}
                                            {e.reason}
                                        </li>
                                    ))}
                                    {report.errors.length > MAX_SHOWN_ERRORS && (
                                        <li className="text-muted-foreground">
                                            و {nf.format(report.errors.length - MAX_SHOWN_ERRORS)} مورد دیگر...
                                        </li>
                                    )}
                                </ul>
                            </div>
                        )}
                        <DialogFooter>
                            <Button variant="outline" onClick={() => handleOpenChange(false)}>
                                بستن
                            </Button>
                        </DialogFooter>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    )
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-xl border p-3 text-center">
            <div className="text-lg font-black">{value}</div>
            <div className="mt-1 text-xs text-muted-foreground">{label}</div>
        </div>
    )
}