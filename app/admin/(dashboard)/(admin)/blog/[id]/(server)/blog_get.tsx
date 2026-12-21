'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { getBlog } from "@/utils/blog_server_util";


export default async function BlogGet(id: number) {
    await requireAdmin();
    return await getBlog(id);
}
