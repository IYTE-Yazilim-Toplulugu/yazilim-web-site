'use server'

import { confirmEmail } from "@/utils/user_server_util";
import type { AuthResult } from "@/lib/auth/schemas";

export default async function ConfirmEmail(input: unknown): Promise<AuthResult> {
    return confirmEmail(input);
}
