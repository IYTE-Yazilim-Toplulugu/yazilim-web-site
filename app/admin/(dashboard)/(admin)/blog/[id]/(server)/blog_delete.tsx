'use server';

import { requireAdmin } from "@/lib/auth/guard";
import { deleteBlog } from "@/utils/blog_server_util";

export default async function BlogDelete(id: number) {
    await requireAdmin();
    return await deleteBlog(id);
}
