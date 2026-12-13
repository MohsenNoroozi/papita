import "server-only"
import { promises as fs } from "node:fs"
import path from "node:path"
import { THUMBNAIL_MAX_BYTES } from "@/lib/media"
import { runFfmpeg } from "./ffmpeg"
import { imageDefinition } from "./import-config"
import type { ServiceResult } from "./types"

export type Thumbnail = { buffer: Buffer; contentType: string; extension: string }

// اولین فریم ویدئو → JPEG (عرض حداکثر ۶۴۰)
export async function createVideoThumbnail(videoPath: string, maxWidth = 640): Promise<ServiceResult<Thumbnail>> {
    const res = await runFfmpeg(
        [
            "-i", videoPath,
            "-frames:v", "1",
            "-vf", `scale='min(${maxWidth},iw)':-2`,
            "-pix_fmt", "yuvj420p",
            "-q:v", "3",
            "-f", "image2pipe",
            "-vcodec", "mjpeg",
            "pipe:1",
        ],
        "ساخت thumbnail ناموفق بود"
    )
    if (!res.ok) return res
    return { ok: true, data: { buffer: res.data, contentType: "image/jpeg", extension: "jpg" } }
}

// استفادهٔ مستقیم از یک فایل تصویر (png / jpg) به‌عنوان thumbnail، بدون تبدیل
export async function loadImageThumbnail(imagePath: string): Promise<ServiceResult<Thumbnail>> {
    const def = imageDefinition(path.extname(imagePath))
    if (!def) return { ok: false, error: "فرمت تصویر پشتیبانی نمی‌شود" }
    try {
        const stat = await fs.stat(imagePath)
        if (!stat.isFile() || stat.size <= 0) return { ok: false, error: "فایل تصویر خالی است یا پیدا نشد" }
        if (stat.size > THUMBNAIL_MAX_BYTES) return { ok: false, error: "حجم تصویر زیاد است (حداکثر ۲ مگابایت)" }
        return {
            ok: true,
            data: { buffer: await fs.readFile(imagePath), contentType: def.mime, extension: def.ext.slice(1) },
        }
    } catch {
        return { ok: false, error: "خواندن فایل تصویر ناموفق بود" }
    }
}