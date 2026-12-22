'use server'

import { resendConfirmation } from "@/utils/user_server_util";
import type { AuthResult } from "@/lib/auth/schemas";

export default async function ResendConfirmation(input: unknown): Promise<AuthResult> {
    return resendConfirmation(input);
}
