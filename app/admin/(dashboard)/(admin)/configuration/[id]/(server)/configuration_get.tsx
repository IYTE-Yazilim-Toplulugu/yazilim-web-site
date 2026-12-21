'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { getConfigurationAdmin } from "@/utils/configuration_server_util"

export default async function ConfigurationGet(id: number) {
    await requireAdmin();
    return getConfigurationAdmin(id)
}
