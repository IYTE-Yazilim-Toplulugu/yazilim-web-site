import { redirect } from "next/navigation";
import { createServer } from "@/lib/supabase/server";
import RegisterForm from "@/components/auth/register-form";

type DepartmentOption = {
    name: string;
    slug: string;
};

export default async function RegisterPage() {
    const supabase = await createServer();
    const { data: userData } = await supabase.auth.getUser();

    if (userData?.user)
        redirect("/");

    const { data, error } = await supabase
        .from("departments")
        .select("name, slug");

    const departments: DepartmentOption[] = Array.isArray(data)
        ? (data as DepartmentOption[])
        : [];

    return (
        <RegisterForm
            departments={departments}
            departmentsError={!!error}
        />
    );
}
