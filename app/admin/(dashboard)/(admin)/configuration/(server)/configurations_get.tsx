'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { getConfigurationsAdmin } from "@/utils/configuration_server_util"

export default async function ConfigurationsAll(page: number, query?: string) {
    await requireAdmin();
    return getConfigurationsAdmin(page, query)
}
