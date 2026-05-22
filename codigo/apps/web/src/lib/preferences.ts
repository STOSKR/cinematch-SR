import { GENRES } from "@/lib/genres";

export function normalizePreferences(value: unknown) {
  const source = Array.isArray(value) ? value : [];

  return GENRES.map((_, index) => {
    const raw = Number(source[index] ?? 0);
    return Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
  });
}

export function topGenresFromPreferences(preferences: number[], limit = 5) {
  return GENRES.map((genre, index) => ({
    genre,
    value: Math.max(0, Math.min(100, Math.round(Number(preferences[index] ?? 0)))),
  }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}
