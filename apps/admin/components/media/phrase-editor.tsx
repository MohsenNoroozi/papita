"use client"

import React, {useCallback, useEffect, useMemo, useRef, useState} from "react"
import {HugeiconsIcon} from "@hugeicons/react"
import {
    Add01Icon,
    Delete02Icon,
    RepeatIcon,
    ArrowLeft04Icon,
    ArrowRight04Icon,
    PlayIcon,
    PauseIcon,
    ArrowDownToDotIcon,
    ArrowLeftToLineIcon, ArrowRightToLineIcon
} from "@hugeicons/core-free-icons"
import {useTimescape} from "timescape/react"
import {Audio, AudioPlayer, AudioSkin} from "@videojs/react/audio"
import {Video, VideoPlayer, VideoSkin} from "@videojs/react/video"
import "@videojs/react/audio/skin.css"
import "@videojs/react/video/skin.css"
import {Button} from "@/components/ui/button"
import {Card, CardContent} from "@/components/ui/card"
import {Textarea} from "@/components/ui/textarea"
import {cn} from "@/lib/utils"
import {createPhrase, deletePhrase, updatePhrase, type PhraseInput} from "@/app/(admin)/media/[id]/sentences/actions"
import {ImportPhrasesDialog} from "@/components/media/import-phrases-dialog"
import {MediaUploadBox} from "@/components/media/media-upload-box"

import type {MediaType} from "@/lib/media"
import type {ImportedPhrase} from "@/lib/import-phrases"

type Sentence = { en: string; fa: string; isFeatured: boolean }
type Phrase = { id: number; startMs: number; endMs: number; isInstruction: boolean; sentences: Sentence[] }
type Draft = PhraseInput

const formatTime = (ms: number) => {
    const safe = Math.max(0, Math.floor(Number.isFinite(ms) ? ms : 0))
    const minutes = Math.floor(safe / 60000)
    const seconds = Math.floor((safe % 60000) / 1000)
    const millis = safe % 1000
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`
}

const TIME_ORIGIN = new Date(2000, 0, 1, 0, 0, 0, 0).getTime()
const TIME_NUDGE_MS = 20

function TimeParts({value, onChange, label, disabled, showHours}: {
    value: number;
    onChange: (value: number) => void;
    label: string;
    disabled: boolean;
    showHours: boolean;
}) {
    const date = useMemo(() => new Date(TIME_ORIGIN + Math.max(0, value)), [value])
    const {getInputProps, getRootProps} = useTimescape({
        date,
        wrapAround: false,
        snapToStep: true,
        onDateChange: (nextDate) => {
            if (nextDate) onChange(Math.max(0, nextDate.getTime() - TIME_ORIGIN))
        },
    })
    const inputClass = "h-9 min-w-[2.5rem] w-[2.5rem] border-0 bg-transparent px-0 mx-0 text-center font-mono text-sm tabular-nums outline-none focus-visible:ring-0"

    return <div className="flex min-w-0 flex-wrap items-center justify-end gap-2" dir="ltr">
        <div {...getRootProps()} role="group" aria-label={label} className="flex min-w-0 items-center gap-0.5 rounded-lg border border-input bg-background px-1.5">
            {showHours && <>
                <input {...getInputProps("hours")} aria-label={`${label}، ساعت`} disabled={disabled} className={inputClass}/>
                <span aria-hidden="true" className="px-px text-muted-foreground">:</span>
            </>}
            <input {...getInputProps("minutes")} aria-label={`${label}، دقیقه`} disabled={disabled} className={inputClass}/>
            <span aria-hidden="true" className="px-px text-muted-foreground">:</span>
            <input {...getInputProps("seconds")} aria-label={`${label}، ثانیه`} disabled={disabled} className={inputClass}/>
            <span aria-hidden="true" className="px-px text-muted-foreground">.</span>
            <input {...getInputProps("milliseconds")} aria-label={`${label}، میلی‌ثانیه`} disabled={disabled} className={cn(inputClass, "min-w-[3rem] w-16")}/>
        </div>
    </div>
}

function draftOf(phrase: Phrase): Draft {
    return {
        startMs: phrase.startMs,
        endMs: phrase.endMs,
        isInstruction: phrase.isInstruction,
        sentences: phrase.sentences.length ? phrase.sentences.map((line) => ({...line})) : [{en: "", fa: "", isFeatured: false}]
    }
}

export function PhraseEditor({mediaId, mediaType, mediaUrl, phrases: initial}: {
    mediaId: number;
    mediaType: MediaType;
    mediaUrl: string | null;
    phrases: Phrase[]
}) {
    const [phrases, setPhrases] = useState(initial)
    const [selectedId, setSelectedId] = useState<number | null>(null)
    const [draft, setDraft] = useState<Draft | null>(null)
    const [currentMs, setCurrentMs] = useState(0)
    const [isPlaying, setIsPlaying] = useState(false)
    const [durationMs, setDurationMs] = useState(0)
    const [loopSelected, setLoopSelected] = useState(false)
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const mediaRef = useRef<HTMLMediaElement>(null)
    const rowRefs = useRef(new Map<number, HTMLTableRowElement>())
    const doubleClickedRef = useRef<number | null>(null)
    const selectedRef = useRef<number | null>(null)
    const draftRef = useRef<Draft | null>(null)
    const dirtyRef = useRef(false)
    const requestRef = useRef(0)
    const lastActiveRef = useRef<number | null>(null)
    const seekPendingRef = useRef(false)
    const pendingSeekTargetRef = useRef(0)
    const loopSelectedRef = useRef(true)
    const frameDurationRef = useRef(1 / 30)
    const temporaryIdRef = useRef(-1)
    const timerRef = useRef<number | null>(null)
    const nudgeIntervalRef = useRef<number | null>(null)
    const playerStepIntervalRef = useRef<number | null>(null)
    const timeNudgeDirectionRef = useRef<{field: "start" | "end"; direction: -1 | 1} | null>(null)
    const playerStepDirectionRef = useRef<-1 | 1 | null>(null)
    const persistRef = useRef<(id: number, next: Draft, create?: boolean) => Promise<void>>(async () => {
    })

    const visiblePlayingId = useMemo(() => phrases.find((phrase) => currentMs >= phrase.startMs && currentMs < phrase.endMs)?.id ?? null, [currentMs, phrases])

    const seek = useCallback((ms: number) => {
        const player = mediaRef.current
        if (!player) return
        const target = Math.max(0, ms) / 1000
        if (player.readyState < HTMLMediaElement.HAVE_METADATA || !Number.isFinite(player.duration)) {
            seekPendingRef.current = true
            pendingSeekTargetRef.current = target
            const applySeek = () => {
                if (!seekPendingRef.current) return
                if (player.readyState < HTMLMediaElement.HAVE_METADATA || !Number.isFinite(player.duration)) return
                player.currentTime = Math.min(pendingSeekTargetRef.current, player.duration)
                setCurrentMs(Math.floor(player.currentTime * 1000))
                seekPendingRef.current = false
                player.removeEventListener("loadedmetadata", applySeek)
                player.removeEventListener("durationchange", applySeek)
            }
            player.addEventListener("loadedmetadata", applySeek)
            player.addEventListener("durationchange", applySeek)
            return
        }
        player.currentTime = Math.min(target, player.duration)
        setCurrentMs(Math.floor(player.currentTime * 1000))
    }, [])

    const selectPhrase = useCallback((phrase: Phrase) => {
        if (timerRef.current !== null) window.clearTimeout(timerRef.current)
        if (selectedRef.current !== null && dirtyRef.current && draftRef.current) {
            void persistRef.current(selectedRef.current, draftRef.current)
        }
        selectedRef.current = phrase.id
        setSelectedId(phrase.id)
        const next = draftOf(phrase)
        draftRef.current = next
        dirtyRef.current = false
        setDraft(next)
        setSaveError(null)
    }, [])

    const persist = useCallback(async (id: number, next: Draft, create = false) => {
        const requestId = ++requestRef.current
        setSaving(true)
        setSaveError(null)
        const result = create ? await createPhrase(mediaId, next) : await updatePhrase(id, next)
        if (requestId !== requestRef.current) return
        setSaving(false)
        if (!result.ok) {
            setSaveError(result.error)
            return
        }
        if (create && result.id) {
            setPhrases((current) => current.map((phrase) => phrase.id === id ? {...phrase, id: result.id!} : phrase))
            if (selectedRef.current === id) {
                selectedRef.current = result.id
                setSelectedId(result.id)
            }
        }
        dirtyRef.current = false
        setPhrases((current) => {
            const persistedId = create ? (result.id ?? id) : id
            return current.map((phrase) => phrase.id === persistedId ? {...phrase, ...next} : phrase).sort((a, b) => a.startMs - b.startMs || a.id - b.id)
        })
    }, [mediaId])

    useEffect(() => {
        persistRef.current = persist
    }, [persist])

    useEffect(() => {
        if (!selectedId || !draft || !dirtyRef.current) return
        const phraseId = selectedId
        const snapshot = draft
        timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            void persist(phraseId, snapshot)
        }, 650)
        return () => {
            if (timerRef.current !== null) window.clearTimeout(timerRef.current)
        }
    }, [draft, persist, selectedId])

    useEffect(() => {
        const row = visiblePlayingId ? rowRefs.current.get(visiblePlayingId) : null
        if (row && visiblePlayingId !== lastActiveRef.current) {
            lastActiveRef.current = visiblePlayingId
            row.scrollIntoView({block: "nearest", behavior: "smooth"})
        }
    }, [visiblePlayingId])

    useEffect(() => {
        loopSelectedRef.current = loopSelected
    }, [loopSelected])

    useEffect(() => {
        const player = mediaRef.current
        if (!player) return
        const syncPlayerState = () => {
            setIsPlaying(!player.paused)
            if (Number.isFinite(player.duration) && player.duration > 0) {
                setDurationMs(Math.floor(player.duration * 1000))
            }
            setCurrentMs(Math.floor(player.currentTime * 1000))
            if (seekPendingRef.current && player.readyState >= HTMLMediaElement.HAVE_METADATA && Number.isFinite(player.duration)) {
                player.currentTime = Math.min(pendingSeekTargetRef.current / 1000, player.duration)
                setCurrentMs(Math.floor(player.currentTime * 1000))
                seekPendingRef.current = false
            }
        }
        const onTimeUpdate = () => {
            const actualMs = Math.floor(player.currentTime * 1000)
            setCurrentMs(actualMs)
            if (player.paused || !loopSelectedRef.current || !selectedRef.current) return
            const phrase = phrases.find((item) => item.id === selectedRef.current)
            if (phrase && actualMs >= phrase.endMs) {
                player.currentTime = phrase.startMs / 1000
                setCurrentMs(phrase.startMs)
            }
        }
        player.addEventListener("timeupdate", onTimeUpdate)
        player.addEventListener("loadedmetadata", syncPlayerState)
        player.addEventListener("durationchange", syncPlayerState)
        player.addEventListener("loadeddata", syncPlayerState)
        player.addEventListener("progress", syncPlayerState)
        syncPlayerState()
        const video = player instanceof HTMLVideoElement ? player as HTMLVideoElement & {
            requestVideoFrameCallback?: (callback: (now: number, metadata: { mediaTime: number }) => void) => number
            cancelVideoFrameCallback?: (id: number) => void
        } : null
        let frameCallbackId: number | null = null
        let previousMediaTime: number | null = null
        const onVideoFrame = (_now: number, metadata: { mediaTime: number }) => {
            if (previousMediaTime !== null) {
                const difference = metadata.mediaTime - previousMediaTime
                if (difference > 0.005 && difference < 0.2) frameDurationRef.current = difference
            }
            previousMediaTime = metadata.mediaTime
            frameCallbackId = video?.requestVideoFrameCallback?.(onVideoFrame) ?? null
        }
        frameCallbackId = video?.requestVideoFrameCallback?.(onVideoFrame) ?? null
        return () => {
            player.removeEventListener("timeupdate", onTimeUpdate)
            player.removeEventListener("loadedmetadata", syncPlayerState)
            player.removeEventListener("durationchange", syncPlayerState)
            player.removeEventListener("loadeddata", syncPlayerState)
            player.removeEventListener("progress", syncPlayerState)
            if (frameCallbackId !== null) video?.cancelVideoFrameCallback?.(frameCallbackId)
        }
    }, [phrases])

    const updateDraft = (next: Draft) => {
        dirtyRef.current = true
        draftRef.current = next
        setDraft(next)
    }

    const changeTimeMs = (field: "start" | "end", value: number) => {
        if (!draftRef.current) return
        const next = {...draftRef.current!, [field === "start" ? "startMs" : "endMs"]: value}
        if (next.endMs <= next.startMs) {
            if (field === "start") {
                next.endMs = next.startMs + 2000
            } else {
                next.startMs = next.endMs - 2000
            }
        }
        setSaveError(null)
        updateDraft(next)
    }

    const stopTimeNudge = useCallback(() => {
        if (nudgeIntervalRef.current !== null) {
            window.clearInterval(nudgeIntervalRef.current)
            nudgeIntervalRef.current = null
        }
        timeNudgeDirectionRef.current = null
    }, [])

    const stopPlayerStep = useCallback(() => {
        if (playerStepIntervalRef.current !== null) {
            window.clearInterval(playerStepIntervalRef.current)
            playerStepIntervalRef.current = null
        }
        playerStepDirectionRef.current = null
    }, [])

    useEffect(() => {
        return () => {
            stopTimeNudge()
            stopPlayerStep()
        }
    }, [stopPlayerStep, stopTimeNudge])

    const startTimeNudge = (field: "start" | "end", direction: -1 | 1) => {
        stopTimeNudge()
        timeNudgeDirectionRef.current = {field, direction}
        const nudge = () => {
            const current = draftRef.current
            if (!current) return
            const key = field === "start" ? "startMs" : "endMs"
            changeTimeMs(field, Math.max(0, current[key] + direction * TIME_NUDGE_MS))
        }
        nudge()
        nudgeIntervalRef.current = window.setInterval(nudge, 50)
    }

    const timeNudgeButton = (field: "start" | "end", direction: -1 | 1) =>
        <Button
            key={`${field}-${direction}`}
            type="button"
            variant="outline"
            size="icon-sm"
            className="touch-none select-none"
            disabled={!activeDraft}
            onClick={(event) => event.preventDefault()}
            aria-label={`${direction === -1 ? 'عقب' : 'جلو'} بردن ${field === "start" ? "زمان شروع" : "زمان پایان"}`}
            title={`${direction === -1 ? 'عقب' : 'جلو'} بردن ${field === "start" ? "زمان شروع" : "زمان پایان"} · ${field === "start" ? "Ctrl" : "Alt"}+${direction === -1 ? "]" : "["}`}
            data-shortcut={`${field === "start" ? "Ctrl" : "Alt"}+${direction === -1 ? "]" : "["}`}
            onPointerDown={(event) => {
                if (event.button !== 0) return
                event.preventDefault()
                startTimeNudge(field, direction)
            }}
            onPointerUp={stopTimeNudge}
            onPointerOut={e => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) stopTimeNudge()
            }}
            onPointerCancel={stopTimeNudge}
            onKeyDown={e => {
                if ((e.key === " " || e.key === "Enter") && !e.repeat) startTimeNudge(field, direction)
            }}
            onKeyUp={e => {
                if (e.key === " " || e.key === "Enter") stopTimeNudge()
            }}
            onBlur={stopTimeNudge}
        >
            <HugeiconsIcon icon={direction === -1 ? ArrowLeft04Icon : ArrowRight04Icon} size={16}/>
        </Button>


    const setFieldToPlayerTime = (field: "start" | "end") => {
        const player = mediaRef.current
        if (!player || !draftRef.current) return
        const value = Math.floor(player.currentTime * 1000)
        changeTimeMs(field, value)
    }

    const togglePlayback = () => {
        const player = mediaRef.current
        if (!player) return
        if (player.paused) void player.play()
        else player.pause()
    }

    const play = () => {
        const player = mediaRef.current
        if (!player) return
        if (player.paused) void player.play()
    }

    const stepVideoFrame = (direction: -1 | 1) => {
        const player = mediaRef.current
        if (!player) return
        player.pause()
        // Audio has no video frames; use a precise 100 ms nudge for timing phrases.
        const stepSeconds = player instanceof HTMLVideoElement ? 1.5 * frameDurationRef.current : 0.1
        seek((player.currentTime + direction * stepSeconds) * 1000)
    }

    const startPlayerStep = (direction: -1 | 1) => {
        stopPlayerStep()
        playerStepDirectionRef.current = direction
        stepVideoFrame(direction)
        playerStepIntervalRef.current = window.setInterval(() => stepVideoFrame(direction), 100)
    }

    const seekToField = (field: "start" | "end") => {
        const value = draftRef.current?.[field === "start" ? "startMs" : "endMs"]
        if (value !== undefined) seek(value)
    }

    const toggleLoopMode = () => {
        setLoopSelected((current) => {
            const next = !current
            loopSelectedRef.current = next
            if (next && selectedId) seek(draftRef.current?.startMs ?? phrases.find((phrase) => phrase.id === selectedId)?.startMs ?? 0)
            return next
        })
    }

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            const target = event.target
            const timeInput = target instanceof HTMLElement && !!target.closest("[data-time-parts]")
            if (!timeInput && target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select, [role='textbox']"))) return
            const key = event.key.toLowerCase()
            const shift = event.shiftKey
            const handle = (action: () => void) => {
                event.preventDefault()
                if (timeInput) event.stopPropagation()
                action()
            }
            if ((key === "arrowup" || key === "arrowdown") && event.ctrlKey !== event.altKey && !event.metaKey) {
                if (!draftRef.current) return
                const field = event.ctrlKey ? "start" : "end"
                const direction = key === "arrowup" ? 1 : -1
                const amount = shift ? 1000 : 1
                handle(() => {
                    const current = draftRef.current
                    if (!current) return
                    const value = field === "start"
                        ? Math.min(current.endMs - 1, Math.max(0, current.startMs + direction * amount))
                        : Math.max(current.startMs + 1, current.endMs + direction * amount)
                    if (value !== (field === "start" ? current.startMs : current.endMs)) changeTimeMs(field, value)
                })
                return
            }
            if (key === "backspace" && event.ctrlKey !== event.altKey && !event.metaKey && !shift) {
                handle(() => seekToField(event.ctrlKey ? "start" : "end"))
                return
            }
            if (key === "arrowleft" || key === "arrowright") {
                if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return
                handle(() => {
                    const direction = key === "arrowleft" ? -1 : 1
                    if (playerStepDirectionRef.current !== null) stopPlayerStep()
                    else startPlayerStep(direction)
                })
                return
            }
            if ((key === "[" || key === "]") && (event.ctrlKey !== event.altKey) && !event.metaKey && !shift) {
                handle(() => {
                    const field = event.ctrlKey ? "start" : "end"
                    const direction = key === "[" ? -1 : 1
                    if (timeNudgeDirectionRef.current) stopTimeNudge()
                    else startTimeNudge(field, direction)
                })
                return
            }
            if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
            const shortcuts: Record<string, () => void> = {
                " ": togglePlayback,
                l: () => toggleLoopMode(),
                "shift+s": () => setFieldToPlayerTime("start"),
                "shift+e": () => setFieldToPlayerTime("end"),
            }
            const action = shortcuts[`${shift ? "shift+" : ""}${key}`]
            if (action) handle(action)
        }

        const onKeyUp = (event: KeyboardEvent) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                if (playerStepDirectionRef.current !== null) stopPlayerStep()
            }
            if (event.key === "[" || event.key === "]") stopTimeNudge()
        }

        window.addEventListener("keydown", onKeyDown, true)
        window.addEventListener("keyup", onKeyUp)
        return () => {
            window.removeEventListener("keydown", onKeyDown, true)
            window.removeEventListener("keyup", onKeyUp)
        }
    })

    const insertPhrase = async (index: number, side: "before" | "after") => {
        if (phrases.length === 0) {
            const startMs = 0
            let endMs = 2000
            if (durationMs > 0) endMs = Math.min(endMs, durationMs)
            if (endMs <= startMs) {
                setSaveError("برای افزودن عبارت، بازهٔ زمانی معتبری در دسترس نیست")
                return
            }
            const temporaryId = temporaryIdRef.current--
            const phrase: Phrase = {id: temporaryId, startMs, endMs, isInstruction: false, sentences: [{en: "", fa: "", isFeatured: false}]}
            setPhrases([phrase])
            selectPhrase(phrase)
            await persist(temporaryId, draftOf(phrase), true)
            return
        }

        const neighbor = phrases[index]
        let startMs: number
        let endMs: number

        if ((index === phrases.length - 1) && side === "after") {
            // اگر neighbor آخرین رکورد است و بعد از آن درج می‌کنیم،
            // زمان شروع = زمان کنونی پلیر
            const player = mediaRef.current
            const playerMs = player ? Math.floor(player.currentTime * 1000) : neighbor.endMs
            startMs = Math.max(neighbor.endMs, playerMs)
            endMs = startMs + 2000
        } else {
            startMs = side === "after" ? neighbor.endMs : Math.max(0, neighbor.startMs - 2000)
            endMs = side === "after" ? neighbor.endMs + 2000 : neighbor.startMs
        }

        if (durationMs > 0) {
            endMs = Math.min(endMs, durationMs)
            startMs = Math.min(startMs, Math.max(0, endMs - 2000))
        }
        if (endMs <= startMs) {
            setSaveError("برای افزودن عبارت، بازهٔ زمانی معتبری در دسترس نیست")
            return
        }

        const temporaryId = temporaryIdRef.current--
        const phrase: Phrase = {id: temporaryId, startMs, endMs, isInstruction: false, sentences: [{en: "", fa: "", isFeatured: false}]}
        setPhrases((current) => [...current, phrase].sort((a, b) => a.startMs - b.startMs || a.id - b.id))
        selectPhrase(phrase)
        await persist(temporaryId, draftOf(phrase), true)
    }

    const remove = async (phrase: Phrase) => {
        if (selectedId === phrase.id && timerRef.current !== null) {
            window.clearTimeout(timerRef.current)
            timerRef.current = null
            dirtyRef.current = false
            requestRef.current++
        }
        const result = await deletePhrase(phrase.id)
        if (!result.ok) {
            setSaveError(result.error);
            return
        }
        setPhrases((current) => current.filter((item) => item.id !== phrase.id))
        if (selectedId === phrase.id) {
            const nextPhrase = phrases.find((item) => item.id !== phrase.id)
            if (nextPhrase) selectPhrase(nextPhrase)
        }
    }

    // عبارت‌های ایمپورت‌شده را بدون ری‌مانت شدن پلیر به لیست اضافه می‌کند
    const handleImported = useCallback((added: ImportedPhrase[]) => {
        setPhrases((current) => [...current, ...added].sort((x, y) => x.startMs - y.startMs || x.id - y.id))
    }, [])

    const activeDraft = selectedId ? draft : null

    return (
        <div className="grid h-[calc(100dvh-17.5rem-5rem)] min-h-0 grid-cols-2 gap-4 pb-2 lg:grid-cols-[5fr_6fr]">
            <div className="flex min-w-0 flex-col gap-4 self-start" dir="ltr">
                <Card className="flex min-w-0 flex-col overflow-hidden py-0 shadow-none">
                    <CardContent className="flex flex-col gap-4 p-4">
                        {
                            mediaUrl ? (
                                <>
                                    <div
                                        className={cn("overflow-hidden rounded-xl", mediaType === "video" ? "bg-black" : "border bg-muted/30 p-3")}
                                        dir="rtl">
                                        {mediaType === "video" ? (
                                            <VideoPlayer>
                                                <VideoSkin style={{width: "100%", aspectRatio: "16 / 9"}}>
                                                    <Video
                                                        ref={mediaRef as React.RefObject<HTMLVideoElement>}
                                                        src={mediaUrl}
                                                        playsInline
                                                        preload="metadata"
                                                        onPlay={() => setIsPlaying(true)}
                                                        onPause={() => setIsPlaying(false)}
                                                        onError={() => setSaveError("پخش فایل مدیا ممکن نیست")}/>
                                                </VideoSkin>
                                            </VideoPlayer>
                                        ) : (
                                            <AudioPlayer>
                                                <AudioSkin
                                                    style={{width: "100%"}}
                                                    className="[&_.audio-seek-button]:hidden [&_.audio-controls-end]:hidden"
                                                >
                                                    <Audio
                                                        ref={mediaRef as React.RefObject<HTMLAudioElement>}
                                                        src={mediaUrl}
                                                        preload="metadata"
                                                        onPlay={() => setIsPlaying(true)}
                                                        onPause={() => setIsPlaying(false)}
                                                        onError={() => setSaveError("پخش فایل مدیا ممکن نیست")}
                                                        style={{width: "100%"}}
                                                    />
                                                </AudioSkin>
                                            </AudioPlayer>
                                        )}
                                    </div>
                                    <div className="flex min-w-0 items-center gap-3 justify-center">
                                        <Button type="button" variant={loopSelected ? "secondary" : "outline"}
                                                size="icon"
                                                className={cn("shrink-0", loopSelected && "inset-shadow-sm ring-1 ring-primary/20")}
                                                onClick={toggleLoopMode} aria-pressed={loopSelected} data-shortcut="L"
                                                aria-label={loopSelected ? "تکرار عبارت انتخاب‌شده فعال" : "پخش پیوسته فعال"}
                                                title={`${loopSelected ? "فقط عبارت انتخاب‌شده" : "پخش پیوسته"} · L`}><HugeiconsIcon
                                            icon={RepeatIcon} size={18}/></Button>
                                        <Button type="button" size="icon-sm" variant="outline" disabled={!activeDraft}
                                                onClick={() => seekToField('start')} data-shortcut="S"
                                                aria-label=" رفتن  به زمان شروع عبارت"
                                                title="رفتن به زمان شروع عبارت · S">
                                            <HugeiconsIcon icon={ArrowLeftToLineIcon} size={16}/>
                                        </Button>
                                        <Button
                                            type="button" variant="outline" size="icon-sm"
                                            className="touch-none select-none"
                                            onPointerDown={(e) => {
                                                if (e.button !== 0) return
                                                e.preventDefault()
                                                startPlayerStep(-1)
                                            }}
                                            onPointerUp={stopPlayerStep}
                                            onPointerLeave={stopPlayerStep}
                                            onPointerCancel={stopPlayerStep}
                                            onKeyDown={e => {
                                                if ((e.key === " " || e.key === "Enter") && !e.repeat) startPlayerStep(-1)
                                            }}
                                            onKeyUp={(e) => {
                                                if (e.key === " " || e.key === "Enter") stopPlayerStep()
                                            }}
                                            onBlur={stopPlayerStep}
                                            data-shortcut="ArrowLeft"
                                            disabled={!mediaUrl} aria-label="یک فریم به عقب" title="یک فریم به عقب"
                                        >
                                            <HugeiconsIcon icon={ArrowLeft04Icon} size={17}/>
                                        </Button>
                                        <Button
                                            type="button" variant="secondary" size="lg"
                                            disabled={!mediaUrl}
                                            onClick={togglePlayback} data-shortcut="Space"
                                            aria-label={isPlaying ? "مکث" : "پخش"}
                                            title="پخش / مکث · Space"
                                        >
                                            <HugeiconsIcon icon={isPlaying ? PauseIcon : PlayIcon} size={32}/>
                                        </Button>
                                        <Button
                                            type="button" variant="outline" size="icon-sm"
                                            className="touch-none select-none"
                                            onPointerDown={e => {
                                                if (e.button !== 0) return
                                                e.preventDefault()
                                                startPlayerStep(1)
                                            }}
                                            onPointerUp={stopPlayerStep}
                                            onPointerLeave={stopPlayerStep}
                                            onPointerCancel={stopPlayerStep}
                                            onKeyDown={(e) => {
                                                if ((e.key === " " || e.key === "Enter") && !e.repeat) startPlayerStep(1)
                                            }}
                                            onKeyUp={(e) => {
                                                if (e.key === " " || e.key === "Enter") stopPlayerStep()
                                            }}
                                            onBlur={stopPlayerStep}
                                            data-shortcut="ArrowRight"
                                            disabled={!mediaUrl} aria-label="یک فریم به جلو" title="یک فریم به جلو"
                                        >
                                            <HugeiconsIcon icon={ArrowRight04Icon} size={17}/>
                                        </Button>
                                        <Button type="button" size="icon-sm" variant="outline" disabled={!activeDraft}
                                                onClick={() => seekToField('end')} data-shortcut="E"
                                                aria-label="رفتن پلیر به زمان پایان"
                                                title="رفتن پلیر به زمان پایان · E">
                                            <HugeiconsIcon icon={ArrowRightToLineIcon} size={16}/>
                                        </Button>

                                        <span className="ms-auto font-mono text-xs tabular-nums">
                                {formatTime(currentMs)}
                                            <span className="text-muted-foreground">/</span>
                                            {formatTime(durationMs)}
                            </span>
                                    </div>
                                    {saveError && <p role="status" className="text-sm text-destructive">{saveError}</p>}
                                    <span className="sr-only" role="status">{saving ? "در حال ذخیره" : "ذخیره‌شده"}</span>
                                </>
                            ) : (
                                <MediaUploadBox mediaId={mediaId} type={mediaType} fileUrl={null}/>
                            )
                        }
                    </CardContent>
                </Card>
                <Card className="shadow-none">
                    <CardContent>
                        <div className="relative z-10 shrink-0">
                            <fieldset disabled={!activeDraft} className="grid grid-cols-1 gap-8 disabled:opacity-55 md:grid-cols-[1fr_1fr]" dir="ltr">
                                <div className="space-y-1.5 text-xs text-muted-foreground">
                                    <div className="flex flex-col items-center gap-1">
                                        <TimeParts
                                            label="زمان شروع" value={activeDraft?.startMs ?? 0}
                                            onChange={(value) => changeTimeMs("start", value)}
                                            disabled={!activeDraft}
                                            showHours={durationMs > 59 * 60 * 1000}
                                        />
                                        <div className="flex shrink-0 items-center gap-1" dir="ltr">
                                            {timeNudgeButton("start", -1)}
                                            <Button
                                                type="button" variant="outline" size="icon-sm"
                                                disabled={!activeDraft}
                                                onClick={() => setFieldToPlayerTime('start')}
                                                aria-label="ثبت زمان فعلی برای شروع"
                                                title="ثبت زمان فعلی برای شروع · Shift+S" data-shortcut="Shift+S">
                                                <HugeiconsIcon icon={ArrowDownToDotIcon} size={17} className="text-destructive"/>
                                            </Button>
                                            {timeNudgeButton("start", 1)}
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-1.5 text-xs text-muted-foreground">
                                    <div className="flex flex-col items-center gap-1">
                                        <TimeParts
                                            label="زمان پایان" value={activeDraft?.endMs ?? 0}
                                            onChange={(value) => changeTimeMs("end", value)}
                                            disabled={!activeDraft}
                                            showHours={durationMs > 59 * 60 * 1000}
                                        />
                                        <div className="flex shrink-0 items-center gap-1" dir="ltr">
                                            {timeNudgeButton("end", -1)}
                                            <Button
                                                type="button" variant="outline" size="icon-sm"
                                                disabled={!activeDraft}
                                                onClick={() => setFieldToPlayerTime('end')}
                                                aria-label="ثبت زمان فعلی برای پایان"
                                                title="ثبت زمان فعلی برای پایان · Shift+E" data-shortcut="Shift+E">
                                                <HugeiconsIcon icon={ArrowDownToDotIcon} size={17} className="text-destructive"/>
                                            </Button>
                                            {timeNudgeButton("end", 1)}
                                        </div>
                                    </div>
                                </div>
                            </fieldset>
                            <div className="space-y-2 pt-4 mt-4 border-t text-left">
                                <label className="flex items-center gap-2 text-sm" dir="rtl">
                                    <input
                                        type="checkbox"
                                        checked={activeDraft?.isInstruction ?? false}
                                        disabled={!activeDraft}
                                        onChange={(event) => updateDraft({...draftRef.current!, isInstruction: event.target.checked})}
                                    />
                                    عبارت توضیحی است
                                </label>
                                {activeDraft?.sentences.map((line, index) =>
                                    <div key={index} className="flex items-start gap-2" dir="ltr">
                                        <Textarea
                                            rows={1}
                                            dir="ltr"
                                            value={line.en} aria-label={`جمله انگلیسی ${index + 1}`}
                                            placeholder="English sentence"
                                            className="field-sizing-content min-h-0 flex-1 resize-none overflow-hidden rounded-md px-3 py-2 text-left text-sm leading-5"
                                            onChange={(event) => {
                                                const sentences = [...(draftRef.current?.sentences ?? [])];
                                                sentences[index] = {...sentences[index], en: event.target.value};
                                                updateDraft({...draftRef.current!, sentences})
                                            }}
                                        />
                                        <Textarea
                                            rows={1} dir="rtl"
                                            value={line.fa} aria-label={`جمله فارسی ${index + 1}`}
                                            placeholder="جمله فارسی"
                                            className="field-sizing-content min-h-0 flex-1 resize-none overflow-hidden rounded-md px-3 py-2 text-sm leading-5"
                                            onChange={(event) => {
                                                const sentences = [...(draftRef.current?.sentences ?? [])];
                                                sentences[index] = {...sentences[index], fa: event.target.value};
                                                updateDraft({...draftRef.current!, sentences})
                                            }}
                                        />
                                        <label className="flex shrink-0 items-center gap-1 pt-2 text-xs" dir="rtl">
                                            <input type="checkbox" checked={line.isFeatured} aria-label={`ویژه کردن جمله ${index + 1}`}
                                                   onChange={(event) => {
                                                       const sentences = [...(draftRef.current?.sentences ?? [])];
                                                       sentences[index] = {...sentences[index], isFeatured: event.target.checked};
                                                       updateDraft({...draftRef.current!, sentences})
                                                   }} />
                                            ویژه
                                        </label>
                                        <Button
                                            type="button" variant="ghost" size="icon-sm" className="mt-1" aria-label="حذف جفت جمله"
                                            disabled={activeDraft.sentences.length <= 1}
                                            onClick={() => updateDraft({
                                                ...draftRef.current!,
                                                sentences: draftRef.current!.sentences.filter((_, i) => i !== index)
                                            })}
                                        ><HugeiconsIcon icon={Delete02Icon} size={16}/></Button>
                                    </div>
                                )}
                                <Button
                                    type="button" variant="outline" size="sm"
                                    onClick={() => updateDraft({
                                        ...draftRef.current!,
                                        sentences: [...draftRef.current!.sentences, {en: "", fa: "", isFeatured: false}]
                                    })}
                                >
                                    <HugeiconsIcon icon={Add01Icon} size={16}/> افزودن جمله
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <ImportPhrasesDialog mediaId={mediaId} onImported={handleImported}/>
            </div>
            <div className="flex-col h-full overflow-hidden">
                <Card className="flex min-h-0 min-w-0 overflow-hidden py-0 shadow-none h-full overflow-hidden">
                    <CardContent className="flex min-h-0 flex-1 flex-col p-0 h-full overflow-auto">
                        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                            <div className="min-h-0 flex-1 overflow-auto">
                                <table className="w-full table-fixed text-sm" dir="ltr">
                                    <thead className="sticky top-0 z-20 bg-muted/90 text-xs text-muted-foreground backdrop-blur">
                                    <tr>
                                        <th className="w-24 px-2 py-3 text-center font-medium">زمان شروع</th>
                                        <th className="w-24 px-2 py-3 text-center font-medium">زمان پایان</th>
                                        <th className="w-16 px-1 py-3 text-center font-medium">توضیحی</th>
                                        <th className="w-12 px-1 py-3 text-center font-medium">ویژه</th>
                                        <th className="px-4 py-3 text-center font-medium">جملات</th>
                                        <th className="w-12 px-1 py-3 text-center font-medium">عملیات</th>
                                    </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                    {phrases.map((phrase, index) => (
                                        <tr
                                            key={phrase.id}
                                            ref={(node) => {
                                                if (node) rowRefs.current.set(phrase.id, node); else rowRefs.current.delete(phrase.id)
                                            }}
                                            onClick={() => selectPhrase(phrase)}
                                            onDoubleClick={() => {
                                                const player = mediaRef.current
                                                if (!player) return
                                                if (!player.paused && doubleClickedRef.current === phrase.id) {
                                                    player.pause()
                                                } else {
                                                    seek(phrase.startMs)
                                                    play()
                                                }
                                                doubleClickedRef.current = phrase.id
                                            }}
                                            className={cn(
                                                "group relative cursor-pointer transition-colors hover:bg-muted/50",
                                                selectedId === phrase.id && "bg-brand-deep/10 hover:bg-brand-deep/10",
                                                visiblePlayingId === phrase.id && "font-semibold"
                                            )}>
                                            <td className="px-2 py-3 text-center font-mono text-xs tabular-nums" dir="ltr">
                                                {formatTime(phrase.startMs)}
                                                {/* دکمه افزودن بعد - روی مرز پایینی، لبه سمت چپ رکورد */}
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    size="icon-sm"
                                                    aria-label="افزودن عبارت بعد"
                                                    title="افزودن بعد"
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        void insertPhrase(index, "after")
                                                    }}
                                                    className="absolute -bottom-3 left-0 z-30 flex h-6 w-6 items-center justify-center rounded-full border bg-background opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
                                                >
                                                    <HugeiconsIcon icon={Add01Icon} size={14}/>
                                                </Button>

                                                {/* دکمه افزودن قبل - فقط برای رکورد اول، روی مرز بالایی، لبه سمت چپ رکورد */}
                                                {index === 0 && (
                                                    <Button
                                                        type="button"
                                                        variant="secondary"
                                                        size="icon-sm"
                                                        aria-label="افزودن عبارت قبل"
                                                        title="افزودن قبل"
                                                        onClick={(e) => {
                                                            e.stopPropagation()
                                                            void insertPhrase(index, "before")
                                                        }}
                                                        className="absolute -top-3 left-0 z-30 flex h-6 w-6 items-center justify-center rounded-full border bg-background opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
                                                    >
                                                        <HugeiconsIcon icon={Add01Icon} size={14}/>
                                                    </Button>
                                                )}
                                            </td>
                                            <td className="px-2 py-3 text-center font-mono text-xs tabular-nums" dir="ltr">{formatTime(phrase.endMs)}</td>
                                            <td className="px-1 py-3 text-center">
                                                <span className={phrase.isInstruction ? "text-brand-deep text-lg text-bold" : "text-muted-foreground"}
                                                      title={phrase.isInstruction ? "توضیحی" : "غیرتوضیحی"}>{phrase.isInstruction ? "☑" : ""}</span>
                                            </td>
                                            <td className="px-1 py-3">
                                                <div className="flex flex-col items-center gap-1">
                                                    {phrase.sentences.map((line, lineIndex) =>
                                                        line.isFeatured ?
                                                            <span key={lineIndex}
                                                                  className="flex h-5 items-center justify-center"
                                                                  role="img"
                                                                  aria-label={`جمله ${lineIndex + 1}، ${line.isFeatured ? "ویژه" : "غیر ویژه"}`}
                                                                  title={line.isFeatured ? "ویژه" : "غیر ویژه"}>
                                                                <span className={cn("h-2 w-2 rounded-full", line.isFeatured ? "bg-brand-deep" : "bg-muted-foreground/40")}/>
                                                            </span>
                                                            : ''
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="space-y-1">
                                                    {phrase.sentences.map((line, lineIndex) =>
                                                        <div key={lineIndex} className="grid grid-cols-2 gap-4">
                                                            <span dir="ltr" className="truncate text-left">
                                                                {line.en || <span className="text-muted-foreground">—</span>}
                                                            </span>
                                                            <span className="truncate">
                                                                {line.fa || <span className="text-muted-foreground">—</span>}
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="relative px-1 py-2 text-center">
                                                <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon-sm"
                                                        aria-label="حذف عبارت"
                                                        title="حذف"
                                                        onClick={() => void remove(phrase)}>
                                                        <HugeiconsIcon icon={Delete02Icon} size={17}
                                                                       className="text-destructive"/>
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {phrases.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="h-36 px-4 text-center text-muted-foreground">
                                                <div className="flex flex-col items-center gap-3">
                                                    <span>هنوز عبارتی ثبت نشده است.</span>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => void insertPhrase(0, "after")}
                                                    >
                                                        <HugeiconsIcon icon={Add01Icon} size={16}/>
                                                        افزودن اولین عبارت
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
