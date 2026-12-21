'use server';

import { requireAdmin } from "@/lib/auth/guard";
import { getBlogsAdmin } from "@/utils/blog_server_util";

export default async function BlogsAll(page: number, query?: string) {
    await requireAdmin();
    return await getBlogsAdmin(page, query)
}
