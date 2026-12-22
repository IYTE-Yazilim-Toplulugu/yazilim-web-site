import { NextRequest, NextResponse } from "next/server";
import { createServer } from "@/lib/supabase/server";

// POST only: Next.js prefetches links with GET, which would sign the user out without a click.
export async function POST(request: NextRequest): Promise<NextResponse> {
    try {
        const supabase = await createServer();
        await supabase.auth.signOut();
    } catch (error) {
        console.error(error);
    }

    return NextResponse.redirect(new URL("/login?reload=true", request.url), 303);
}
