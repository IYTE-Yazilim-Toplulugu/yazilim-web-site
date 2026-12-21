'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { Configuration } from "@/types/types_config";
import { updateConfiguration } from "@/utils/configuration_server_util";

export default async function ConfigurationUpdate(configuuration: Configuration) {
    await requireAdmin();
    return updateConfiguration(configuuration);
}
