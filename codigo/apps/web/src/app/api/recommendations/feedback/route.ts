import { NextResponse } from "next/server";
import type { RecommendationFeedbackAction, Technique } from "@/lib/demo-data";
import {
  applyRecommendationFeedback,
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

type FeedbackBody = {
  movieId?: unknown;
  action?: unknown;
  technique?: unknown;
  n?: unknown;
  mode?: unknown;
  userSource?: unknown;
  userId?: unknown;
  members?: unknown;
  preferences?: unknown;
};

function clampCount(value: unknown) {
  const count = Number(value ?? 10);
  return Number.isFinite(count) ? Math.max(1, Math.min(50, count)) : 10;
}

function parseAction(value: unknown): RecommendationFeedbackAction | null {
  return value === "like" || value === "dislike" ? value : null;
}

function parseTechnique(value: unknown): Technique {
  return value === "SRC" || value === "HIBRIDO" || value === "SRBC" ? value : "HIBRIDO";
}

function parseMembers(value: unknown) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function resolveDatasetProfile(
  userId: unknown,
  profiles: Record<string, UserProfile>,
  preferences?: unknown,
) {
  const id = String(userId ?? "");
  const profile = profiles[id];
  if (!profile) return null;

  return withComputedNeighbors(
    {
      ...profile,
      preferences: Array.isArray(preferences) ? preferences : profile.preferences,
    },
    profiles,
  );
}

async function resolveRegisteredProfile(profiles: Record<string, UserProfile>) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { status: 500, error: "Supabase no está configurado." } as const;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: 401, error: "Inicia sesión para actualizar tus gustos." } as const;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("preferences")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    return { status: 500, error: "No se pudo leer tu perfil." } as const;
  }

  return {
    supabase,
    userId: user.id,
    profile: withComputedNeighbors(
      createRegisteredProfile(user.id, data?.preferences ?? user.user_metadata?.preferences),
      profiles,
    ),
  } as const;
}

async function persistRegisteredPreferences(
  registered: Awaited<ReturnType<typeof resolveRegisteredProfile>>,
  preferences: number[],
  profiles: Record<string, UserProfile>,
) {
  if ("error" in registered) return registered;

  const { error } = await registered.supabase
    .from("profiles")
    .update({
      preferences,
      updated_at: new Date().toISOString(),
    })
    .eq("id", registered.userId);

  if (error) {
    return { status: 500, error: "No se pudieron guardar tus gustos." } as const;
  }

  return {
    profile: withComputedNeighbors(
      createRegisteredProfile(registered.userId, preferences),
      profiles,
    ),
  } as const;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as FeedbackBody | null;
  if (!body) {
    return NextResponse.json({ error: "Feedback no válido." }, { status: 400 });
  }

  const action = parseAction(body.action);
  const movieId = Number(body.movieId);
  if (!action || !Number.isFinite(movieId)) {
    return NextResponse.json({ error: "Indica película y feedback válidos." }, { status: 400 });
  }

  const technique = parseTechnique(body.technique);
  const n = clampCount(body.n);
  const mode = body.mode === "group" ? "group" : "individual";
  const userSource = (body.userSource === "registered" ? "registered" : "dataset") as UserSource;
  const [catalog, profiles] = await Promise.all([loadCatalog(), loadProfiles()]);
  const movie = catalog.find((item) => item.movieId === movieId);

  if (!movie) {
    return NextResponse.json({ error: "Película no encontrada en el catálogo." }, { status: 404 });
  }

  if (mode === "group") {
    const members = parseMembers(body.members);
    if (!members.includes("registered:self")) {
      return NextResponse.json({ error: "Añade Mi perfil al grupo para actualizar tus gustos." }, { status: 400 });
    }

    const registered = await resolveRegisteredProfile(profiles);
    if ("error" in registered) {
      return NextResponse.json({ error: registered.error }, { status: registered.status });
    }

    const nextPreferences = applyRecommendationFeedback(registered.profile.preferences, movie, action);
    const persisted = await persistRegisteredPreferences(registered, nextPreferences, profiles);
    if ("error" in persisted) {
      return NextResponse.json({ error: persisted.error }, { status: persisted.status });
    }

    const groupProfiles = members
      .map((member) => {
        if (member === "registered:self") return persisted.profile;
        const id = member.startsWith("dataset:") ? member.slice("dataset:".length) : member;
        return profiles[id] ?? null;
      })
      .filter((profile): profile is UserProfile => Boolean(profile));

    if (groupProfiles.length < MIN_GROUP_SIZE) {
      return NextResponse.json({ error: `Selecciona al menos ${MIN_GROUP_SIZE} perfiles para el grupo.` }, { status: 400 });
    }

    if (groupProfiles.length > MAX_GROUP_SIZE) {
      return NextResponse.json({ error: `El grupo no puede tener más de ${MAX_GROUP_SIZE} perfiles.` }, { status: 400 });
    }

    return NextResponse.json({
      mode,
      technique,
      profile: { ...serializeProfile(persisted.profile, "Mi perfil"), id: "registered:self" },
      recommendations: recommendForGroup(groupProfiles, profiles, catalog, technique, n),
    });
  }

  if (userSource === "registered") {
    const registered = await resolveRegisteredProfile(profiles);
    if ("error" in registered) {
      return NextResponse.json({ error: registered.error }, { status: registered.status });
    }

    const nextPreferences = applyRecommendationFeedback(registered.profile.preferences, movie, action);
    const persisted = await persistRegisteredPreferences(registered, nextPreferences, profiles);
    if ("error" in persisted) {
      return NextResponse.json({ error: persisted.error }, { status: persisted.status });
    }

    return NextResponse.json({
      mode,
      technique,
      profile: serializeProfile(persisted.profile, "Mi perfil"),
      recommendations: recommendForProfile(persisted.profile, profiles, catalog, technique, n),
    });
  }

  const baseProfile = resolveDatasetProfile(body.userId, profiles, body.preferences);
  if (!baseProfile) {
    return NextResponse.json({ error: "Usuario del dataset no encontrado." }, { status: 404 });
  }

  const nextPreferences = applyRecommendationFeedback(baseProfile.preferences, movie, action);
  const profile = withComputedNeighbors(
    {
      ...baseProfile,
      preferences: nextPreferences,
    },
    profiles,
  );

  return NextResponse.json({
    mode,
    technique,
    profile: serializeProfile(profile),
    recommendations: recommendForProfile(profile, profiles, catalog, technique, n),
  });
}
