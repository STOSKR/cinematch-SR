import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { normalizePreferences, topGenresFromPreferences } from "@/lib/preferences";
import { loadProfiles, type UserProfile } from "@/lib/recommender";

export type UserOption = {
  id: number | string;
  label: string;
  preferences: number[];
  topGenres: string[];
};

function processedPath(fileName: string) {
  const localPath = path.resolve(process.cwd(), "data", "processed", fileName);
  if (existsSync(localPath)) return localPath;
  return path.resolve(process.cwd(), "..", "..", "data", "processed", fileName);
}

export function serializeProfile(profile: Pick<UserProfile, "id" | "preferences">, label?: string) {
  const preferences = normalizePreferences(profile.preferences);
  const topGenres = topGenresFromPreferences(preferences);

  return {
    id: profile.id,
    label: label ?? `Perfil ${profile.id}`,
    preferences,
    topGenres: topGenres.map((item) => item.genre),
  };
}

export async function loadDatasetUsers(): Promise<UserOption[]> {
  let csv = "";
  let profiles: Record<string, UserProfile> = {};

  try {
    [csv, profiles] = await Promise.all([
      readFile(processedPath("usuarios.csv"), "utf8"),
      loadProfiles(),
    ]);
  } catch {
    return [];
  }

  const lines = csv.trim().split(/\r?\n/);

  return lines
    .slice(1)
    .map((line): UserOption | null => {
      const columns = line.split(";");
      const id = Number(columns[1]);
      if (!Number.isFinite(id)) return null;

      const profile = profiles[String(id)];
      const serialized = serializeProfile(profile ?? { id, preferences: [] }, `Perfil ${id}`);

      return {
        id,
        label: serialized.label,
        preferences: serialized.preferences,
        topGenres: serialized.topGenres,
      };
    })
    .filter((user): user is UserOption => user !== null);
}
