'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { Configuration } from "@/types/types_config";
import { createConfiguration } from "@/utils/configuration_server_util";

export default async function ConfigurationCreate(configuration: Configuration) {
    await requireAdmin();
    return createConfiguration(configuration);
}
