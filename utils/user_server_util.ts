import { createServer } from "@/lib/supabase/server";
import supabase from "@/lib/supabase/supabase";
import { AuthError, UserResponse } from "@supabase/auth-js";
import { UserInfo } from "@/types/types_user";
import {
    AUTH_ERRORS,
    type AuthErrorCode,
    type AuthResult,
    confirmSchema,
    loginSchema,
    registerSchema,
    resendSchema,
} from "@/lib/auth/schemas";

const pageSize = 50;

function authError(code: AuthErrorCode): AuthResult {
    return { ok: false, error: AUTH_ERRORS[code], code };
}

function mapSupabaseErrorCode(
    error: unknown,
    fallback: AuthErrorCode
): AuthErrorCode {
    const code =
        typeof error === "object" && error !== null && "code" in error
            ? (error as { code?: unknown }).code
            : undefined;

    switch (code) {
        case "invalid_credentials":
            return "invalid_credentials";
        case "email_not_confirmed":
            return "email_not_confirmed";
        case "user_already_exists":
        case "email_exists":
            return "user_already_exists";
        case "over_request_rate_limit":
        case "over_email_send_rate_limit":
            return "rate_limited";
        default:
            return fallback;
    }
}

export async function register(data: unknown): Promise<AuthResult> {
    const parsed = registerSchema.safeParse(data);
    if (!parsed.success)
        return authError("invalid_input");

    const input = parsed.data;

    try {
        const server = await createServer();

        if (input.department) {
            const { data: department, error: departmentError } = await server
                .from("departments")
                .select("slug")
                .eq("slug", input.department)
                .maybeSingle();

            if (departmentError || !department)
                return authError("invalid_input");
        }

        const profile = {
            fullName: input.fullName,
            isStudent: input.isStudent,
            fromIZTECH: input.fromIZTECH,
            ...(input.schoolNumber !== undefined
                ? { schoolNumber: input.schoolNumber }
                : {}),
            ...(input.department !== undefined
                ? { department: input.department }
                : {}),
            ...(input.place !== undefined ? { place: input.place } : {}),
            phone: input.phone,
        };

        const response = await server.auth.signUp({
            email: input.email,
            password: input.password,
            options: { data: profile },
        });

        if (response.error) {
            return authError(
                mapSupabaseErrorCode(response.error, "unknown")
            );
        }

        return response.data?.session
            ? { ok: true, next: "home" }
            : { ok: true, next: "check_email" };
    } catch {
        return authError("unknown");
    }
}

export async function login(data: unknown): Promise<AuthResult> {
    const parsed = loginSchema.safeParse(data);
    if (!parsed.success)
        return authError("invalid_input");

    try {
        const server = await createServer();
        const response = await server.auth.signInWithPassword({
            email: parsed.data.email,
            password: parsed.data.password,
        });

        if (response.error) {
            return authError(
                mapSupabaseErrorCode(response.error, "unknown")
            );
        }

        return { ok: true, next: "home" };
    } catch {
        return authError("unknown");
    }
}

export async function confirmEmail(data: unknown): Promise<AuthResult> {
    const parsed = confirmSchema.safeParse(data);
    if (!parsed.success)
        return authError("confirm_failed");

    try {
        const server = await createServer();
        const response = await server.auth.verifyOtp({
            type: parsed.data.type,
            token_hash: parsed.data.token_hash,
        });

        if (response.error) {
            return authError(
                mapSupabaseErrorCode(response.error, "confirm_failed")
            );
        }

        return { ok: true, next: "home" };
    } catch {
        return authError("unknown");
    }
}

export async function resendConfirmation(data: unknown): Promise<AuthResult> {
    const parsed = resendSchema.safeParse(data);
    if (!parsed.success)
        return authError("invalid_input");

    try {
        const server = await createServer();
        const response = await server.auth.resend({
            type: "signup",
            email: parsed.data.email,
        });

        if (response.error) {
            const code = mapSupabaseErrorCode(response.error, "unknown");
            if (code === "rate_limited")
                return authError("rate_limited");
        }

        return { ok: true, next: "check_email" };
    } catch {
        return authError("unknown");
    }
}

export async function signOut() {
    const supabase = await createServer();
    await supabase?.auth.signOut();
}

export async function getUser(id: string) {
    try {
        const { data, error } = await supabase
            .from("full_users")
            .select<"*", UserInfo>()
            .filter("id", "eq", id);

        if (error)
            console.error(error);

        console.log("getUser", data?.at(0));

        return data && data.length >= 1 ? data.at(0) : null;
    }
    catch (err) {
        if (err instanceof Error && !err.message.includes("UUID")) { // Except Invalid UUID Error
            console.log(err);
        }

        return null;
    }
}

export async function getUserCount() {
    const { count, error } = await supabase
        .from("user_infos")
        .select("*", { count: "exact", head: true }); // `head: true` means return only headers, not data

    if (!count && error) {
        console.error("Error fetching user count:", error);
        return 0;
    }

    return count || 0;
}

export async function getUsers(page: number, query?: string) {
    page--; if (page < 0) page = 0; const index = page * pageSize;

    let q = supabase
        .from("full_users")
        .select<"*", UserInfo>("*", {
            count: "exact"
        });

    if (query && query.length > 0) {
        if (!query.startsWith("%") && !query.endsWith("%"))
            query = `%${query}%`;
        q = q.ilike('search_impl', query);
    }

    const { data, error, count } = await q
        .order("created_at", {
            ascending: false
        })
        .range(index, index + pageSize - 1);

    if (error)
        console.error(error);

    return {
        data: data,
        pageCount: !count ? 1 : Math.ceil(count / pageSize)
    };
}

export async function deleteUser(id: string): Promise<UserResponse> {
    try {
        return await supabase.auth.admin.deleteUser(id, false);
    }
    catch (err) {
        if (err instanceof Error && !err.message.includes("UUID")) { // Except Invalid UUID Error
            console.log(err);
        }

        return { data: { user: null }, error: new AuthError("UUID was invalid.") };
    }
}

export async function updateUser(user: any) {
    delete user.email;

    const id = user.id;
    if (!id || typeof id !== "string")
        return { error: "Invalid user id." };

    const { error } = await supabase
        .from("user_infos")
        .update(user)
        .filter("id", "eq", id);

    return { error };
}
