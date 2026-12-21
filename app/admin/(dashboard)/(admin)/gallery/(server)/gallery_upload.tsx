'use server'

import { requireAdmin } from "@/lib/auth/guard";
import {ImageUploadInfo, uploadImage} from "@/utils/gallery_server_util";

export default async function GalleryUploadServer(info: ImageUploadInfo){
    await requireAdmin();
    return uploadImage(info);
}