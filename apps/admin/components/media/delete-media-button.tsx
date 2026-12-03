"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { HugeiconsIcon } from "@hugeicons/react"
import { Delete02Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/sources/confirm-dialog"
import { deleteMedia } from "@/app/(admin)/media/[id]/actions"

export function DeleteMediaButton({ mediaId, sourceId, title }: { mediaId: number; sourceId: number; title: string | null }) {
    const router = useRouter()
    const [pending, startTransition] = useTransition()

    function handleConfirm() {
        startTransition(async () => {
            const res = await deleteMedia(mediaId)
            if (!res.ok) {
                toast.error(res.error)
                return
            }
            toast.success("مدیا حذف شد")
            router.replace(`/sources/${sourceId}/media`)
        })
    }

    return (
        <ConfirmDialog
            title="حذف مدیا"
            description={`مدیا «${title || "بدون عنوان"}»، عبارت‌های آن و فایل‌هایش برای همیشه حذف می‌شوند. این کار قابل بازگشت نیست.`}
            confirmLabel="حذف مدیا"
            onConfirm={handleConfirm}
            trigger={
                <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    className="h-10 border-destructive px-5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                    <HugeiconsIcon icon={Delete02Icon} size={18} aria-hidden="true" />
                    حذف مدیا
                </Button>
            }
        />
    )
}
