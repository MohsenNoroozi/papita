"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import { Card, CardContent } from "@/components/ui/card"
import { SelectCheckbox } from "@/components/users/select-checkbox"
import { setMediaWord, setMediaWords } from "@/app/(admin)/media/[id]/words/actions"

type MediaWord = {
    id: number
    en: string
    fa: string
    example: string | null
    exampleFa: string | null
    level: number
    sense: string | null
    selected: boolean
}

const levelLabel = (level: number) => new Intl.NumberFormat("fa-IR").format(level)

export function MediaWordsList({ mediaId, words: initialWords }: { mediaId: number; words: MediaWord[] }) {
    const [words, setWords] = useState(initialWords)
    const [pending, startTransition] = useTransition()
    const selectedCount = words.filter((word) => word.selected).length
    const allSelected = words.length > 0 && selectedCount === words.length

    function toggle(wordId: number, selected: boolean) {
        const previous = words
        setWords((current) => current.map((word) => word.id === wordId ? { ...word, selected } : word))
        startTransition(async () => {
            const result = await setMediaWord(mediaId, wordId, selected)
            if (!result.ok) {
                setWords((current) => current.map((word) => word.id === wordId ? { ...word, selected: previous.find((item) => item.id === wordId)?.selected ?? false } : word))
                toast.error(result.error)
            }
        })
    }

    function toggleAll(selected: boolean) {
        const previous = words
        setWords((current) => current.map((word) => ({ ...word, selected })))
        startTransition(async () => {
            const changedIds = words.filter((word) => word.selected !== selected).map((word) => word.id)
            const result = await setMediaWords(mediaId, changedIds, selected)
            if (!result.ok) {
                const previousSelection = new Map(previous.map((word) => [word.id, word.selected]))
                setWords((current) => current.map((word) => ({ ...word, selected: previousSelection.get(word.id) ?? false })))
                toast.error(result.error)
            }
        })
    }

    return (
        <Card dir="rtl" className="gap-0 py-0 shadow-none h-[calc(100vh-350px)]">
            <CardContent className="p-0 overflow-auto">
                <div className="flex items-center justify-between gap-4 border-b px-4 py-3">
                    <p className="text-sm text-muted-foreground">{new Intl.NumberFormat("fa-IR").format(selectedCount)} از {new Intl.NumberFormat("fa-IR").format(words.length)} واژه انتخاب شده</p>
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                        <SelectCheckbox checked={allSelected} disabled={pending || words.length === 0} onChange={toggleAll} label="انتخاب همه واژه‌ها" />
                        انتخاب همه
                    </label>
                </div>

                {words.length === 0 ? (
                    <div className="p-8 text-center text-sm text-muted-foreground">این منبع هنوز واژه‌ای ندارد.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <div className="min-w-[1100px]">
                            <div className="grid grid-cols-[32px_48px_1.2fr_1.2fr_2fr_2fr_72px_1.5fr] items-center gap-3 border-b bg-muted/40 px-4 py-3 text-xs font-medium text-muted-foreground text-center">
                                <span></span>
                                <span>شناسه</span>
                                <span>انگلیسی</span>
                                <span>فارسی</span>
                                <span>مثال</span>
                                <span>ترجمه مثال</span>
                                <span>زمینه</span>
                                <span>سطح</span>
                            </div>
                            {words.map((word, index) => (
                                <div key={word.id} className={`grid grid-cols-[32px_48px_1.2fr_1.2fr_2fr_2fr_72px_1.5fr] items-center gap-3 px-4 py-3 text-sm ${index < words.length - 1 ? "border-b" : ""}`}>
                                    <SelectCheckbox checked={word.selected} disabled={pending} onChange={(selected) => toggle(word.id, selected)} label={`افزودن ${word.en} به مدیا`} />
                                    <span className="text-center">{new Intl.NumberFormat("fa-IR").format(word.id)}</span>
                                    <span dir="auto" className="truncate text-center" title={word.en}>{word.en}</span>
                                    <span dir="auto" className="truncate text-center" title={word.fa}>{word.fa}</span>
                                    <span dir="auto" className="truncate" title={word.example ?? ""}>{word.example}</span>
                                    <span dir="auto" className="truncate" title={word.exampleFa ?? ""}>{word.exampleFa}</span>
                                    <span dir="auto" className="truncate" title={word.sense ?? ""}>{word.sense}</span>
                                    <span className="text-center">{levelLabel(word.level)}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
