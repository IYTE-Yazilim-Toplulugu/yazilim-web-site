'use server';

import { getCurrentUser, getUserFlags } from "@/lib/auth/guard";
import { Survey } from "@/types/types";
import { getSurveys } from "@/utils/survey_server_util";

export default async function surveysGet(
    answeredSurveyIds: number[]
): Promise<{ data: Survey[]; error: unknown }> {
    const safeIds = Array.isArray(answeredSurveyIds)
        ? answeredSurveyIds.filter(
              (x): x is number =>
                  typeof x === "number" && Number.isSafeInteger(x) && x > 0
          )
        : [];

    const user = await getCurrentUser();
    const flags = user ? await getUserFlags(user.id) : null;

    return await getSurveys(safeIds, flags);
}
