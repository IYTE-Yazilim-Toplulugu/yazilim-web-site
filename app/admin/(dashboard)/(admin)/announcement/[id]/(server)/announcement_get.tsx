'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { getAnnouncement } from "@/utils/announcement_server_util"

export default async function AnnouncementGet(id: number) {
    await requireAdmin();
    return getAnnouncement(id)
}



