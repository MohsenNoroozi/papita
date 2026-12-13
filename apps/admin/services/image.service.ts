import "server-only"
import { runFfmpeg } from "./ffmpeg"
import type { ServiceResult } from "./types"

// برش مربعی از وسط + تغییر اندازه + پس‌زمینهٔ سفید برای PNG شفاف
export function createSquareJpeg(imagePath: string, size = 512): Promise<ServiceResult<Buffer>> {
    const filter =
        `color=white:s=${size}x${size}[bg];` +
        `[0:v]crop=min(iw\\,ih):min(iw\\,ih),scale=${size}:${size}[fg];` +
        `[bg][fg]overlay=shortest=1:format=auto,format=yuvj420p`
    return runFfmpeg(
        ["-i", imagePath, "-filter_complex", filter, "-frames:v", "1", "-q:v", "3", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1"],
        "پردازش تصویر ناموفق بود"
    )
}