'use server';
import { requireAdmin } from "@/lib/auth/guard";
import { Blog } from "@/types/types_blog";
import { createBlog } from "@/utils/blog_server_util";


export default async function BlogCreate(blogData: Blog) {
    await requireAdmin();
    return createBlog(blogData);
}
