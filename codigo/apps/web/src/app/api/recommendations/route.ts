import { NextResponse } from "next/server";
import { techniqueLabels, type Technique } from "@/lib/demo-data";
import {
  createRegisteredProfile,
  loadCatalog,
  loadProfiles,
  recommendForGroup,
  recommendForProfile,
  type UserProfile,
  withComputedNeighbors,
} from "@/lib/recommender";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { serializeProfile } from "@/lib/users";

type UserSource = "dataset" | "registered";

const MIN_GROUP_SIZE = 2;
const MAX_GROUP_SIZE = 5;

function clampCount(value: number) {
  return Number.isFinite(value) ? Math.max(1, Math.min(50, value)) : 10;
}

function parseUserIds(value: string | null) {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseMembers(value: string | null, legacyUserIds: string | null) {
  const explicitMembers = (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (explicitMembers.length) return explicitMembers;

  return parseUserIds(legacyUserIds).map((id) => `dataset:${id}`);
}

function parsePreferences(value: string | null) {
  if (!value) return null;
  try {
    const preferences = JSON.parse(value) as unknown;
    return Array.isArray(preferences) ? preferences : null;
  } catch {
    return null;
  }
}

async function loadRegisteredProfile(profiles: Record<string, UserProfile>) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { status: 500, error: "Supabase no está configurado." } as const;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: 401, error: "Inicia sesión para usar Mi cuenta." } as const;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("preferences")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    return { status: 500, error: "No se pudo leer tu perfil." } as const;
  }

  const profile = withComputedNeighbors(
    createRegisteredProfile(user.id, data?.preferences ?? user.user_metadata?.preferences),
    profiles,
  );

  if (!profile.preferences.some((value) => value > 0)) {
    return { status: 400, error: "Guarda preferencias antes de usar Mi cuenta." } as const;
  }

  return { profile } as const;
}

async function resolveIndividualProfile(
  userSource: UserSource,
  userId: string | null,
  profiles: Record<string, UserProfile>,
  preferencesOverride: unknown,
) {
  if (userSource === "registered") {
    return loadRegisteredProfile(profiles);
  }

  if (!userId) {
    return { status: 400, error: "Selecciona un usuario del dataset." } as const;
  }

  const profile = profiles[String(userId)];

  if (!profile) {
    return { status: 404, error: "Usuario del dataset no encontrado." } as const;
  }

  return {
    profile: Array.isArray(preferencesOverride)
      ? withComputedNeighbors({ ...profile, preferences: preferencesOverride }, profiles)
      : profile,
  } as const;
}

async function resolveGroupProfiles(members: string[], profiles: Record<string, UserProfile>) {
  const groupProfiles: UserProfile[] = [];
  let registeredIncluded = false;

  for (const member of members) {
    if (member === "registered:self") {
      const registered = await loadRegisteredProfile(profiles);
      if ("error" in registered) return { status: registered.status, error: registered.error } as const;
      groupProfiles.push(registered.profile);
      registeredIncluded = true;
      continue;
    }

    const id = member.startsWith("dataset:") ? member.slice("dataset:".length) : member;
    const profile = profiles[id];
    if (profile) groupProfiles.push(profile);
  }

  return { groupProfiles, registeredIncluded } as const;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const technique = (searchParams.get("technique") ?? "SRBC") as Technique;
  const n = clampCount(Number(searchParams.get("n") ?? 10));
  const mode = searchParams.get("mode") ?? "individual";
  const userSource = (searchParams.get("userSource") ?? "dataset") as UserSource;
  const catalog = await loadCatalog();
  const profiles = await loadProfiles();

  if (mode === "group") {
    const members = parseMembers(searchParams.get("members"), searchParams.get("userIds"));
    const groupResult = await resolveGroupProfiles(members, profiles);
    if ("error" in groupResult) {
      return NextResponse.json({ error: groupResult.error }, { status: groupResult.status });
    }

    const { groupProfiles, registeredIncluded } = groupResult;

    if (groupProfiles.length < MIN_GROUP_SIZE) {
      return NextResponse.json({ error: `Selecciona al menos ${MIN_GROUP_SIZE} perfiles para el grupo.` }, { status: 400 });
    }

    if (groupProfiles.length > MAX_GROUP_SIZE) {
      return NextResponse.json({ error: `El grupo no puede tener más de ${MAX_GROUP_SIZE} perfiles.` }, { status: 400 });
    }

    return NextResponse.json({
      mode,
      technique,
      label: techniqueLabels[technique] ?? technique,
      source: registeredIncluded ? "motor Next.js con perfiles dataset, Mi perfil y Borda Count" : "motor Next.js con perfiles dataset y Borda Count",
      recommendations: recommendForGroup(groupProfiles, profiles, catalog, technique, n),
      profile: {
        id: "group",
        label: "Grupo",
        preferences: [],
        topGenres: [],
      },
    });
  }

  const profileResult = await resolveIndividualProfile(
    userSource,
    searchParams.get("userId"),
    profiles,
    parsePreferences(searchParams.get("preferences")),
  );
  if ("error" in profileResult) {
    return NextResponse.json({ error: profileResult.error }, { status: profileResult.status });
  }

  return NextResponse.json({
    mode,
    technique,
    label: techniqueLabels[technique] ?? technique,
    source: userSource === "registered" ? "motor Next.js con perfil Supabase" : "motor Next.js con dataset procesado",
    profile: serializeProfile(profileResult.profile),
    recommendations: recommendForProfile(profileResult.profile, profiles, catalog, technique, n),
  });
}
