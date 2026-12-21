'use server';
import { requireAdmin } from "@/lib/auth/guard";
import { Survey } from "@/types/types";
import { updateSurvey } from "@/utils/survey_server_util";

export default async function SurveyUpdate(surveyData: Survey) {
    await requireAdmin();
    return updateSurvey(surveyData);
}
