import "server-only"
import path from "node:path"

export type ResolvedFolder = { ok: true; dir: string } | { ok: false; error: string }

// فقط مسیر کامل (absolute) پوشه روی سرور
export function resolveImportFolder(input: unknown): ResolvedFolder {
    const value = typeof input === "string" ? input.trim() : ""
    if (!value) return { ok: false, error: "آدرس پوشه را وارد کنید" }
    if (!path.isAbsolute(value)) return { ok: false, error: "آدرس پوشه باید مسیر کامل باشد" }
    return { ok: true, dir: path.resolve(value) }
}