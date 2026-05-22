"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { GENRES } from "@/lib/genres";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function safeRedirect(value: FormDataEntryValue | string | null | undefined, fallback: string) {
  const target = String(value ?? "");
  return target.startsWith("/") && !target.startsWith("//") ? target : fallback;
}

function withAuthParams(target: string, params: Record<string, string>) {
  const [pathname, query = ""] = target.split("?");
  const search = new URLSearchParams(query);
  Object.entries(params).forEach(([key, value]) => search.set(key, value));
  return `${pathname}?${search.toString()}`;
}

function normalizePreferences(value: unknown) {
  const source = Array.isArray(value) ? value : [];

  return GENRES.map((_, index) => {
    const raw = Number(source[index] ?? 0);
    return Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
  });
}

function collectPreferences(formData: FormData) {
  const raw = String(formData.get("preferences") ?? "[]");

  try {
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return normalizePreferences([]);
  }
}

async function authCallbackUrl() {
  const headerStore = await headers();
  const origin = headerStore.get("origin");
  return origin ? `${origin}/auth/callback?next=${encodeURIComponent("/recommend?registered=1")}` : undefined;
}

export async function signIn(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const redirectTo = safeRedirect(formData.get("redirect_to"), "/recommend");
  if (!supabase) redirect(withAuthParams(redirectTo, { auth: "login", error: "supabase" }));

  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(withAuthParams(redirectTo, { auth: "login", error: "credentials" }));

  redirect(redirectTo);
}

export async function signUp(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const redirectTo = safeRedirect(formData.get("redirect_to"), "/preferences");
  if (!supabase) redirect(withAuthParams(redirectTo, { auth: "register", error: "supabase" }));

  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const displayName = String(formData.get("display_name") ?? "");
  const preferences = collectPreferences(formData);

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: await authCallbackUrl(),
      data: {
        display_name: displayName,
        preferences,
      },
    },
  });

  if (error) redirect(withAuthParams(redirectTo, { auth: "register", error: "signup" }));
  redirect(withAuthParams(redirectTo, { auth: "login", notice: "check-email" }));
}

export async function updatePreferences(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/preferences?error=supabase");

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/preferences?auth=login&error=session");

  const preferences = collectPreferences(formData);
  const displayName = String(formData.get("display_name") ?? "").trim();

  const { error } = await supabase
    .from("profiles")
    .update({
      preferences,
      ...(displayName ? { display_name: displayName } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) redirect("/preferences?error=preferences");
  redirect("/preferences?saved=1");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/");
}
