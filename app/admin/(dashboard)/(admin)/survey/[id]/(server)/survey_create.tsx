'use server';
import { requireAdmin } from "@/lib/auth/guard";
import { Survey } from "@/types/types";
import { createSurvey } from "@/utils/survey_server_util";


export default async function SurveyCreate(surveyData: Survey) {
    await requireAdmin();
    return createSurvey(surveyData);
}
