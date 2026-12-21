import type { User } from "@supabase/supabase-js";

export type UserFlags = {
  is_admin: boolean;
  is_special: boolean;
  is_student: boolean;
};

export async function getCurrentUser(): Promise<User | null> {
  throw new Error("not implemented");
}

export async function getUserFlags(_userId: string): Promise<UserFlags> {
  throw new Error("not implemented");
}

export async function requireUser(): Promise<User> {
  throw new Error("not implemented");
}

export async function requireAdmin(): Promise<User> {
  throw new Error("not implemented");
}
