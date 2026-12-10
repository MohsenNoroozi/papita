"use client"

import { useRouter, useSelectedLayoutSegment } from "next/navigation"
import { cn } from "@/lib/utils"

const TABS = [
    { segment: "progress", label: "پیشرفت" },
    { segment: "profile", label: "مشخصات" },
] as const

export function UserTabs({ userId }: { userId: string }) {
    // segment فعال زیر layout کاربر: "progress" | "profile"
    const active = useSelectedLayoutSegment()
    const router = useRouter()

    return (
        <nav aria-label="بخش‌های کاربر" className="border-t">
            <ul className="flex">
                {TABS.map(({ segment, label }) => {
                    const isActive = active === segment
                    return (
                        <li key={segment}>
                            <button
                                type="button"
                                onClick={() => router.replace(`/users/${userId}/${segment}`)}
                                role="link"
                                tabIndex={0}
                                aria-current={isActive ? "page" : undefined}
                                className={cn(
                                    "relative block px-5 py-3 text-sm text-foreground/80 transition-colors hover:text-brand-deep",
                                    isActive &&
                                    "font-medium text-brand-deep after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand-deep"
                                )}
                            >
                                {label}
                            </button>
                        </li>
                    )
                })}
            </ul>
        </nav>
    )
}
