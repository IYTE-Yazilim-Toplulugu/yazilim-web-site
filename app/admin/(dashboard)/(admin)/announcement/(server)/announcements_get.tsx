'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { getAnnouncementsAdmin } from "@/utils/announcement_server_util"

export default async function AnnouncementsAll(page: number, query?: string) {
    await requireAdmin();
    return getAnnouncementsAdmin(page, query)
}
