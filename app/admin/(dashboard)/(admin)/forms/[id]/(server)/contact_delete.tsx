'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { deleteContact } from "@/utils/contact_server_util"


export default async function ContactDelete(id: number) {
    await requireAdmin();
    return deleteContact(id)
}
