'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { getContactAdmin } from "@/utils/contact_server_util"

export default async function ContactGet(id: number) {
    await requireAdmin();
    return getContactAdmin(id)
}
