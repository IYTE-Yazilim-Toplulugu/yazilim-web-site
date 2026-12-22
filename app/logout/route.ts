import { NextRequest, NextResponse } from "next/server";
import { createServer } from "@/lib/supabase/server";

export async function GET(request: NextRequest): Promise<NextResponse> {
    try {
        const supabase = await createServer();
        await supabase.auth.signOut();
    } catch (error) {
        console.error(error);
    }

    return NextResponse.redirect(new URL("/login?reload=true", request.url));
}
