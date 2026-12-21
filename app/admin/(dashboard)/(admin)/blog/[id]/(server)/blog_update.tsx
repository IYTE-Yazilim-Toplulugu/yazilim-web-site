'use server';
import { requireAdmin } from "@/lib/auth/guard";
import { Blog } from "@/types/types_blog";
import { updateBlog } from "@/utils/blog_server_util";

export default async function BlogUpdate(blogData: Blog) {
    await requireAdmin();
    return updateBlog(blogData);
}
