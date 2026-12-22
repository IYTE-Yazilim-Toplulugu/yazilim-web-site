import "server-only";
import {createClient} from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// @ts-ignore
const supabase = createClient(supabaseUrl, supabaseKey);

export default supabase;

