'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { Contact } from "@/types/types_contact";
import { updateContact } from "@/utils/contact_server_util";

export default async function ContactUpdate(contact: Contact) {
    await requireAdmin();
    return updateContact(contact);
}
