'use server'
import { requireAdmin } from "@/lib/auth/guard";
import { Survey } from "@/types/types";
import { getSurveyAnswers, getSurveysAdmin } from "@/utils/survey_server_util";

export default async function SurveysAll(page: number, query?: string) {
    await requireAdmin();
    return getSurveysAdmin(page, query)
}

export async function SurveyAnswersAll(surveys: Survey[]) {
    await requireAdmin();
    return getSurveyAnswers(surveys);
}
