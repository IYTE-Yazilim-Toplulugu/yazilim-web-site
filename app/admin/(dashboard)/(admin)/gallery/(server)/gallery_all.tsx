'use server'
import { requireAdmin } from "@/lib/auth/guard";
import {getGalleryImages} from "@/utils/gallery_server_util";

export default async function GalleryAllServer(page: number, query?: string){
    await requireAdmin();
    return getGalleryImages(page, query);
}