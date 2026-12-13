import "server-only"
import { promises as fs } from "node:fs"
import Papa from "papaparse"

export const toLatinDigits = (s: string) =>
    s
        .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
        .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))

export const normalizeHeader = (h: string) =>
    h.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[\s_-]/g, "")

export type CsvRow = { row: number; values: Record<string, string> } // row: شمارهٔ ردیف در فایل (۱ = هدر)
export type CsvReadResult = { ok: true; rows: CsvRow[] } | { ok: false; error: string }

export const cell = (values: Record<string, string>, column: string) =>
    String(values[normalizeHeader(column)] ?? "").trim()

export async function readCsv(filePath: string, requiredColumns: readonly string[]): Promise<CsvReadResult> {
    try {
        const stat = await fs.stat(filePath)
        if (!stat.isFile()) return { ok: false, error: "فایل CSV پیدا نشد" }
    } catch {
        return { ok: false, error: "فایل CSV پیدا نشد" }
    }

    const text = await fs.readFile(filePath, "utf8")
    const parsed = Papa.parse<Record<string, string>>(text, {
        header: true,
        skipEmptyLines: "greedy",
        transformHeader: normalizeHeader,
    })

    const fatal = parsed.errors.find((e) => e.type === "Quotes")
    if (fatal) return { ok: false, error: `فایل CSV معتبر نیست (ردیف ${(fatal.row ?? 0) + 2})` }

    const headers = new Set(parsed.meta.fields ?? [])
    const missing = requiredColumns.filter((c) => !headers.has(normalizeHeader(c)))
    if (missing.length) return { ok: false, error: `ستون‌های الزامی پیدا نشد: ${missing.join("، ")}` }

    return { ok: true, rows: parsed.data.map((values, i) => ({ row: i + 2, values })) }
}