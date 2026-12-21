'use server'

import { requireAdmin } from "@/lib/auth/guard";
import {getUsers} from "@/utils/user_server_util";

export default async function UsersAllServer(page: number, query?: string){
    await requireAdmin();
    return getUsers(page, query);
}