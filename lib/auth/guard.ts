import type { User } from "@supabase/supabase-js";
import { createServer } from "@/lib/supabase/server";
import supabase from "@/lib/supabase/supabase";

export type UserFlags = {
  is_admin: boolean;
  is_special: boolean;
  is_student: boolean;
};

const EMPTY_FLAGS: UserFlags = {
  is_admin: false,
  is_special: false,
  is_student: false,
};

export async function getCurrentUser(): Promise<User | null> {
  const serverClient = await createServer();
  const { data, error } = await serverClient.auth.getUser();
  if (error || !data?.user) {
    return null;
  }
  return data.user;
}

export async function getUserFlags(userId: string): Promise<UserFlags> {
  const { data, error } = await supabase
    .from("user_infos")
    .select("is_admin,is_special,is_student")
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) {
    return { ...EMPTY_FLAGS };
  }

  return {
    is_admin: data.is_admin === true,
    is_special: data.is_special === true,
    is_student: data.is_student === true,
  };
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("UNAUTHENTICATED");
  }
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  const flags = await getUserFlags(user.id);
  if (flags.is_admin !== true) {
    throw new Error("FORBIDDEN");
  }
  return user;
}
