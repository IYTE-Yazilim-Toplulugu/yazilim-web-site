"use server";
import { requireAdmin } from "@/lib/auth/guard";
import { uploadImage } from "@/utils/survey_server_util";

export default async function imageUpload(file: File) {
    await requireAdmin();
    return uploadImage(file)

}
