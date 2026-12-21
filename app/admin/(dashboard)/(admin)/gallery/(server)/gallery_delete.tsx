'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { deleteImage } from "@/utils/gallery_server_util";

export default async function GalleryDeleteServer(id: number) {
    await requireAdmin();
    return deleteImage(id);
}
