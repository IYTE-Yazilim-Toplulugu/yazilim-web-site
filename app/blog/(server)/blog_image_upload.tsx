'use server';

import { requireUser } from "@/lib/auth/guard";
import { imageUploadBlog } from "@/utils/blog_server_util";

export default async function BlogImageUpload(file: File) {
    await requireUser();
    return imageUploadBlog(file);
}
