"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import { Delete02Icon } from "@hugeicons/core-free-icons"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/sources/confirm-dialog"
import { deleteCollection } from "../../actions"

export function DeleteCollectionButton({ id, title }: { id: number; title: string }) {
    const router = useRouter()
    const [pending, startTransition] = useTransition()
    function confirm() {
        startTransition(async () => {
            try {
                const result = await deleteCollection(id)
                if (!result.ok) {
                    toast.error(result.error)
                    return
                }
                toast.success("مجموعه حذف شد")
                router.replace("/collections")
            } catch {
                toast.error("حذف مجموعه انجام نشد")
            }
        })
    }
    return (
        <ConfirmDialog title="حذف مجموعه" confirmLabel="حذف مجموعه" onConfirm={confirm}
            description={`مجموعه «${title}» حذف می‌شود. منابع آن باقی می‌مانند و از مجموعه جدا می‌شوند.`}
            trigger={
                <Button type="button" variant="outline" disabled={pending}
                    className="h-10 border-destructive px-5 text-destructive hover:bg-destructive/10 hover:text-destructive">
                    <HugeiconsIcon icon={Delete02Icon} size={18} aria-hidden="true" />
                    حذف مجموعه
                </Button>
            } />
    )
}
