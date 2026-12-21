'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { Announcement } from "@/types/types_announcement"
import { createAnnouncement } from "@/utils/announcement_server_util";

export default async function AnnouncementCreate(announcement: Announcement) {
    await requireAdmin();
    return createAnnouncement(announcement);
}
