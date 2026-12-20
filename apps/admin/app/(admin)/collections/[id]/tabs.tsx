"use client"

import Link from "next/link"
import { useSelectedLayoutSegment } from "next/navigation"
import { cn } from "@/lib/utils"

export function CollectionTabs({ id }: { id: number }) {
    const active = useSelectedLayoutSegment()
    return (
        <nav aria-label="بخش‌های مجموعه" className="border-t">
            <ul className="flex">
                {[{ segment: "sources", label: "منابع" }, { segment: "settings", label: "مشخصات" }].map(({ segment, label }) => (
                    <li key={segment}>
                        <Link href={`/collections/${id}/${segment}`} aria-current={active === segment ? "page" : undefined}
                            className={cn("relative block px-5 py-3 text-sm text-foreground/80 hover:text-brand-deep",
                                active === segment && "font-medium text-brand-deep after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand-deep")}>
                            {label}
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    )
}
