'use server'

import { requireAdmin } from "@/lib/auth/guard";
import { deleteUser } from "@/utils/user_server_util";

export default async function UserDeleteServer(id: string){
    await requireAdmin();
    return deleteUser(id);
}