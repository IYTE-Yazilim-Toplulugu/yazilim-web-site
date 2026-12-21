'use server'

import { requireAdmin } from "@/lib/auth/guard";
import { deleteAnnouncement } from "@/utils/announcement_server_util"


export default async function AnnouncementDelete(id: number) {
    await requireAdmin();
    return deleteAnnouncement(id)
}
