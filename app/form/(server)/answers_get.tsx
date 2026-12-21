'use server';

import { getCurrentUser } from "@/lib/auth/guard";
import { getAnsweredSurveys } from "@/utils/survey_server_util";

const COOKIE_ID_RE = /^survey-\d{10,16}-[a-z0-9]{1,16}$/;

export default async function answeredSurveysGet(
    cookieId: string | null
): Promise<{ data: { survey_id: number }[]; error: unknown }> {
    const user = await getCurrentUser();
    const validCookieId =
        typeof cookieId === "string" && COOKIE_ID_RE.test(cookieId)
            ? cookieId
            : null;

    if (!user && !validCookieId) {
        return { data: [], error: null };
    }

    return await getAnsweredSurveys(user?.id ?? null, validCookieId);
}
