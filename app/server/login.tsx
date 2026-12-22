'use server'

import { login } from "@/utils/user_server_util";
import type { AuthResult } from "@/lib/auth/schemas";

export default async function Login(input: unknown): Promise<AuthResult> {
    return login(input);
}
