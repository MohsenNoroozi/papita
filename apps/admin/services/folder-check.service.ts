import "server-only"
import { promises as fs } from "node:fs"
import path from "node:path"
import { CSV_EXTENSION, imageDefinition, mediaDefinition, WORDS_CSV_NAME } from "./import-config"
import { resolveImportFolder } from "./folder-path"
import type { FolderCheckResult, FolderCsvFile, FolderImageFile, FolderMediaFile } from "./types"

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" })
const emptyData = (): FolderCheckResult["data"] => ({ media: [], csv: [], image: null })

const fail = (message: string): FolderCheckResult => ({
    ok: false,
    canContinue: false,
    message,
    problems: [],
    data: emptyData(),
})

export async function checkFolder(folder: string): Promise<FolderCheckResult> {
    const resolved = resolveImportFolder(folder)
    if (!resolved.ok) return fail(resolved.error)
    const dir = resolved.dir

    try {
        if (!(await fs.stat(dir)).isDirectory()) throw new Error()
    } catch {
        return fail("پوشه پیدا نشد یا قابل دسترسی نیست")
    }

    const entries = (await fs.readdir(dir, { withFileTypes: true }))
        .filter((e) => e.isFile())
        .map((e) => e.name)
        .sort(collator.compare)

    const csv: FolderCsvFile[] = []
    const images: FolderImageFile[] = []
    const csvByName = new Map<string, FolderCsvFile>()
    const imageByName = new Map<string, FolderImageFile>() // اولین تصویر (به ترتیب نام) برای هر نام

    for (const fileName of entries) {
        const { name, ext } = path.parse(fileName)
        const file = { name, fileName, path: path.join(dir, fileName) }
        if (ext.toLowerCase() === CSV_EXTENSION) {
            csv.push(file)
            csvByName.set(name.toLowerCase(), file)
        } else if (imageDefinition(ext)) {
            images.push(file)
            if (!imageByName.has(name.toLowerCase())) imageByName.set(name.toLowerCase(), file)
        }
    }

    const media: FolderMediaFile[] = []
    const videoNames = new Set<string>()
    for (const fileName of entries) {
        const { name, ext } = path.parse(fileName)
        const def = mediaDefinition(ext)
        if (!def) continue
        if (def.type === "video") videoNames.add(name.toLowerCase())
        media.push({
            name,
            fileName,
            path: path.join(dir, fileName),
            type: def.type,
            csvFileName: csvByName.get(name.toLowerCase())?.fileName ?? null,
            imageFileName: def.type === "video" ? (imageByName.get(name.toLowerCase())?.fileName ?? null) : null,
        })
    }

    // تصویر منبع: اولین تصویری که thumbnail یک ویدئو نیست
    const image = images.find((i) => !videoNames.has(i.name.toLowerCase())) ?? null

    const problems: string[] = []
    const wordsCsv = csvByName.get(path.parse(WORDS_CSV_NAME).name)

    if (!media.length) problems.push("هیچ فایل مدیایی (mp4 / mp3) پیدا نشد")
    if (!wordsCsv) problems.push(`فایل ${WORDS_CSV_NAME} پیدا نشد`)

    const noCsv = media.filter((m) => !m.csvFileName)
    if (noCsv.length) problems.push(`فایل CSV این مدیاها پیدا نشد: ${noCsv.map((m) => m.fileName).join("، ")}`)

    const seen = new Set<string>()
    const dups = new Set<string>()
    for (const m of media) {
        const key = m.name.toLowerCase()
        if (seen.has(key)) dups.add(m.name)
        seen.add(key)
    }
    if (dups.size) problems.push(`نام تکراری بین فایل‌های مدیا: ${[...dups].join("، ")}`)

    const customThumbs = media.filter((m) => m.imageFileName).length
    const videos = media.filter((m) => m.type === "video").length
    const notes = [
        image ? `تصویر منبع: ${image.fileName}.` : "تصویری برای منبع پیدا نشد (اختیاری).",
        videos
            ? `thumbnail: ${customThumbs} ویدئو با تصویر هم‌نام، ${videos - customThumbs} ویدئو از روی اولین فریم.`
            : null,
    ].filter(Boolean)

    const ok = problems.length === 0
    return {
        ok,
        canContinue: media.length > 0 || !!wordsCsv,
        message:
            (ok
                ? `${media.length} فایل مدیا، ${csv.length} فایل CSV و ${WORDS_CSV_NAME} پیدا شد.`
                : `مشکلاتی در پوشه پیدا شد (${problems.length} مورد).`) +
            " " +
            notes.join(" "),
        problems,
        data: { media, csv, image },
    }
}