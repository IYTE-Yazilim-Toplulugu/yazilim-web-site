'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { getSurvey } from "@/utils/survey_server_util";


export default async function SurveyGet(id: number) {
    await requireAdmin();
    return await getSurvey(id);
}
