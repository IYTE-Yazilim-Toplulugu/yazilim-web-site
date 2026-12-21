'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { deleteConfiguration } from "@/utils/configuration_server_util"


export default async function ConfigurationDelete(id: number) {
    await requireAdmin();
    return deleteConfiguration(id)
}
