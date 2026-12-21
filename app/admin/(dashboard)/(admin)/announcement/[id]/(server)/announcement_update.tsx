'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { updateAnnouncement } from "@/utils/announcement_server_util"
import { Announcement } from "@/types/types_announcement"

export default async function AnnouncementUpdate(announcement: Announcement) {
    await requireAdmin();
    return updateAnnouncement(announcement);
}
