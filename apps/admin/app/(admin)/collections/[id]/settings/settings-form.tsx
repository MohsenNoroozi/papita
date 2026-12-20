"use client"

import { useState, useTransition, type FormEvent } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { updateCollection } from "../../actions"
import { DeleteCollectionButton } from "./delete-collection-button"
import { CollectionImageCard } from "./collection-image-card"

export function CollectionSettings({ id, title: initialTitle, imageUrl }: {
    id: number; title: string; imageUrl: string | null
}) {
    const [title, setTitle] = useState(initialTitle)
    const [pending, startTransition] = useTransition()
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!title.trim() || pending) return
        startTransition(async () => {
            const result = await updateCollection(id, title)
            if (result.ok) {
                setTitle(title.trim())
                toast.success("مشخصات مجموعه ذخیره شد")
            } else toast.error(result.error)
        })
    }
    return (
        <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
            <CollectionImageCard collectionId={id} imageUrl={imageUrl} />
            <div className="space-y-4">
            <Card className="shadow-none">
                <CardHeader><CardTitle>مشخصات مجموعه</CardTitle></CardHeader>
                <CardContent>
                    <form onSubmit={submit} className="space-y-5">
                        <Field>
                            <FieldLabel htmlFor="collection-title">عنوان مجموعه</FieldLabel>
                            <Input id="collection-title" value={title} onChange={(e) => setTitle(e.target.value)}
                                required maxLength={200} />
                        </Field>
                        <Button type="submit" className="bg-brand-deep" disabled={pending || !title.trim() || title.trim() === initialTitle}>
                            {pending ? "در حال ذخیره..." : "ذخیره تغییرات"}
                        </Button>
                    </form>
                </CardContent>
            </Card>
            <div className="text-left"><DeleteCollectionButton id={id} title={initialTitle} /></div>
            </div>
        </div>
    )
}

