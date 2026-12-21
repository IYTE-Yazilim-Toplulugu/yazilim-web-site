'use server'

import { requireAdmin } from "@/lib/auth/guard";
import { updateUser } from "@/utils/user_server_util";

export default async function UserDetailUpdateServer(user: any){
    await requireAdmin();
    return updateUser(user);
}