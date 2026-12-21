'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { Contact } from "@/types/types_contact";
import { createContact } from "@/utils/contact_server_util";

export default async function ContactCreate(contact: Contact) {
    await requireAdmin();
    return createContact(contact);
}
