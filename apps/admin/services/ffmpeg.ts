import "server-only"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import ffmpegPath from "ffmpeg-static"
import type { ServiceResult } from "./types"

const run = promisify(execFile)

// خروجی از stdout (pipe) خوانده می‌شود؛ فایل موقت ساخته نمی‌شود
export async function runFfmpeg(args: string[], failure: string): Promise<ServiceResult<Buffer>> {
    const bin = process.env.FFMPEG_PATH || ffmpegPath
    if (!bin) return { ok: false, error: "ffmpeg در دسترس نیست" }
    try {
        const { stdout } = await run(bin, ["-v", "error", ...args], {
            encoding: "buffer",
            maxBuffer: 10 * 1024 * 1024,
            timeout: 60_000,
        })
        return stdout.length ? { ok: true, data: stdout } : { ok: false, error: failure }
    } catch {
        return { ok: false, error: failure }
    }
}