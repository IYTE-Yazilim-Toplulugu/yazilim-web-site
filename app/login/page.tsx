import { redirect } from "next/navigation";
import { createServer } from "@/lib/supabase/server";
import LoginForm from "@/components/auth/login-form";

export default async function LoginPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    const supabase = await createServer();
    const { data } = await supabase.auth.getUser();

    if (data?.user)
        redirect("/");

    const params = await searchParams;
    const reload = params.reload === "true";

    return <LoginForm reload={reload} />;
}
