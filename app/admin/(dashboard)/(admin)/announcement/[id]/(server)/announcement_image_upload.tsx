"use server";
import { requireAdmin } from "@/lib/auth/guard";
import { uploadAnnouncementImage } from "@/utils/announcement_server_util";

export default async function AnnouncementImageUpload(file: File) {
    await requireAdmin();
    return uploadAnnouncementImage(file)

}
