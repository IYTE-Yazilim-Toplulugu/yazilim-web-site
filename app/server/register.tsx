'use server'

import { register } from "@/utils/user_server_util";
import type { AuthResult } from "@/lib/auth/schemas";

export default async function Register(input: unknown): Promise<AuthResult> {
    return register(input);
}
