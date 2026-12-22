import Link from "next/link";
import { AUTH_ERRORS } from "@/lib/auth/schemas";
import ConfirmButton from "@/components/auth/confirm-button";

export default async function ConfirmEmailPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    const params = await searchParams;
    const tokenHash =
        typeof params.token_hash === "string" ? params.token_hash : "";
    const type = typeof params.type === "string" ? params.type : "";

    if (!tokenHash || type !== "email") {
        return (
            <main className="min-h-screen flex flex-col items-center justify-center gap-4 pt-20 px-4 bg-background text-foreground">
                <p className="text-center text-destructive">
                    {AUTH_ERRORS.confirm_failed}
                </p>
                <Link
                    href="/login"
                    className="text-sm text-muted-foreground underline"
                >
                    Back to sign in
                </Link>
            </main>
        );
    }

    return (
        <main className="min-h-screen flex flex-col items-center justify-center gap-4 pt-20 px-4 bg-background text-foreground">
            <h1 className="text-2xl font-semibold text-center">
                Confirm your email address
            </h1>
            <ConfirmButton tokenHash={tokenHash} />
        </main>
    );
}
