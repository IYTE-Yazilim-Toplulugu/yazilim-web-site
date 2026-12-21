'use server'

import { requireAdmin } from "@/lib/auth/guard";
import { getContactsAdmin } from "@/utils/contact_server_util"

export default async function ContactsAll(page: number, query?: string) {
    await requireAdmin();
    return getContactsAdmin(page, query)
}
