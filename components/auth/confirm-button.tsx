"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import ConfirmEmail from "@/app/server/confirm-email";
import { AUTH_ERRORS } from "@/lib/auth/schemas";

export default function ConfirmButton({ tokenHash }: { tokenHash: string }) {
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleConfirm = async () => {
        setError(null);
        setSubmitting(true);
        try {
            const result = await ConfirmEmail({
                token_hash: tokenHash,
                type: "email",
            });
            if (result.ok) {
                window.location.href = "/";
                return;
            }
            setError(result.error);
        } catch {
            setError(AUTH_ERRORS.unknown);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="flex flex-col items-center gap-3">
            <Button
                type="button"
                onClick={handleConfirm}
                disabled={submitting}
                className="cursor-pointer"
            >
                Confirm email
            </Button>
            {error && (
                <div className="flex flex-col items-center gap-2 text-center">
                    <p className="text-sm text-destructive">{error}</p>
                    <Link
                        href="/login"
                        className="text-sm text-muted-foreground underline"
                    >
                        Back to sign in
                    </Link>
                </div>
            )}
        </div>
    );
}
