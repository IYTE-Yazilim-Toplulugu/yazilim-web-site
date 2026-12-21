'use server';
import { requireAdmin } from "@/lib/auth/guard";
import { deleteSurvey } from '@/utils/survey_server_util';

export default async function SurveyDelete(id: number) {
    await requireAdmin();
    return await deleteSurvey(id);
}
