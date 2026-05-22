import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Recommendation, RecommendationFeedbackAction, Technique } from "@/lib/demo-data";
import { GENRES } from "@/lib/genres";

export type CatalogMovie = {
  movieId: number;
  title: string;
  posterPath?: string;
  averageRating: number;
  votes: number;
  internalGenres: number[];
  genres: string[];
  keywords: string[];
  imdbId: string;
};

export type UserProfile = {
  id: number | string;
  preferences: number[];
  history?: Record<string, number>;
  neighbors?: Array<[string, number]>;
};

type ProfilesMap = Record<string, UserProfile>;

const LOW_THRESHOLD_RATIO = 0.40;
const TOP_PREFS_MIN = 5;
const TOP_PREFS_MAX = 8;
const VOTE_CONFIDENCE_BASE = 1000;
const FAVORABLE_THRESHOLD = 3.0;
const NUM_NEIGHBORS = 50;
const POSTER_OVERRIDES: Record<number, string> = {
  13: "/arw2vcBveWOVZr6pxd9XTd1TdQa.jpg",
  107: "/kJZoAHq1SLDdWjeNGtlHAnGpmFV.jpg",
  203: "/9msfwOeGc9uL1iRRTBdEf15XonC.jpg",
  240: "/hek3koDUyRQk7FIhPXsa6mT2Zc3.jpg",
  274: "/uS9m8OBk1A8eM9I042bx8XXpqAq.jpg",
  278: "/9cqNxx0GxF0bflZmeSMuL5tnGzr.jpg",
  311: "/i0enkzsL5dPeneWnjl1fCWm6L7k.jpg",
  424: "/sF1U4EUQS8YHUYjNl3pMGNIQyr0.jpg",
  497: "/8VG8fDNiy50H4FedGwdSVUPoaJe.jpg",
  510: "/3jcbDmRFiQ83drXNOvRDeKHxS0C.jpg",
  550: "/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg",
  629: "/99X2SgyFunJFXGAYnDv3sb9pnUD.jpg",
  680: "/vQWk5YBFWF4bZaofAbv0tShwBvQ.jpg",
  769: "/9OkCLM73MIU2CrKZbqiT8Ln1wY2.jpg",
  1422: "/nT97ifVT2J1yMQmeq20Qblg61T.jpg",
  244786: "/7fn624j5lj3xTme2SgiLCeuedmO.jpg",
  264644: "/2hHDMeYyZjbGWn0BeNH1cTMxuM7.jpg",
};

let catalogCache: Promise<CatalogMovie[]> | null = null;
let profilesCache: Promise<ProfilesMap> | null = null;

function processedPath(fileName: string) {
  const localPath = path.resolve(process.cwd(), "data", "processed", fileName);
  if (existsSync(localPath)) return localPath;
  return path.resolve(process.cwd(), "..", "..", "data", "processed", fileName);
}

function parseCsvLine(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === "\"") {
      quoted = !quoted;
      continue;
    }
    if (char === ";" && !quoted) {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }

  cells.push(current);
  return cells;
}

function parseNumberList(value: string | undefined) {
  if (!value) return [];
  return Array.from(value.matchAll(/-?\d+(?:\.\d+)?/g), (match) => Number(match[0])).filter(Number.isFinite);
}

function parseStringList(value: string | undefined) {
  if (!value) return [];
  const quoted = Array.from(value.matchAll(/'([^']+)'/g), (match) => match[1]);
  if (quoted.length) return quoted;
  return value.replace(/^\[|\]$/g, "").split(",").map((item) => item.trim()).filter(Boolean);
}

function repairText(value: string) {
  let text = value;

  if (/[ÃÂâÄÅÐÑç¾Žäº±¼]/.test(text)) {
    const decoded = Buffer.from(text, "latin1").toString("utf8");
    if (decoded && !decoded.includes("\uFFFD")) text = decoded;
  }

  return text
    .replaceAll("Animaci¢n", "Animación")
    .replaceAll("Fantas¡a", "Fantasía")
    .replaceAll("Historica", "Histórica");
}

function normalizePreferences(preferences: unknown) {
  const source = Array.isArray(preferences) ? preferences : [];

  return GENRES.map((_, index) => {
    const raw = Number(source[index] ?? 0);
    return Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : 0;
  });
}

function clampPreference(value: number) {
  return Math.min(100, Math.max(0, Number(value.toFixed(1))));
}

function pearsonCorrelation(left: number[], right: number[]) {
  const size = Math.min(left.length, right.length);
  if (!size) return 0;

  const a = left.slice(0, size);
  const b = right.slice(0, size);
  const meanA = a.reduce((sum, value) => sum + value, 0) / size;
  const meanB = b.reduce((sum, value) => sum + value, 0) / size;
  let numerator = 0;
  let sumSqA = 0;
  let sumSqB = 0;

  for (let index = 0; index < size; index += 1) {
    const da = a[index] - meanA;
    const db = b[index] - meanB;
    numerator += da * db;
    sumSqA += da * da;
    sumSqB += db * db;
  }

  const denominator = Math.sqrt(sumSqA * sumSqB);
  return denominator > 1e-10 ? numerator / denominator : 0;
}

function pearsonToAffinity(pearson: number) {
  return Number(((pearson + 1) * 50).toFixed(2));
}

export function computeNeighborsForProfile(profile: UserProfile, profiles: ProfilesMap, nNeighbors = NUM_NEIGHBORS) {
  const preferences = normalizePreferences(profile.preferences);

  return Object.entries(profiles)
    .filter(([id]) => String(id) !== String(profile.id))
    .map(([id, otherProfile]) => [
      String(id),
      pearsonToAffinity(pearsonCorrelation(preferences, normalizePreferences(otherProfile.preferences))),
    ] as [string, number])
    .sort((a, b) => b[1] - a[1])
    .slice(0, nNeighbors);
}

export function withComputedNeighbors(profile: UserProfile, profiles: ProfilesMap): UserProfile {
  return {
    ...profile,
    neighbors: computeNeighborsForProfile(profile, profiles),
  };
}

export function applyRecommendationFeedback(
  preferences: unknown,
  movie: Pick<CatalogMovie, "internalGenres">,
  action: RecommendationFeedbackAction,
) {
  const next = normalizePreferences(preferences);
  const genreIds = Array.from(new Set(movie.internalGenres))
    .map((genre) => Math.trunc(Number(genre)))
    .filter((genre) => genre >= 0 && genre < GENRES.length);

  if (!genreIds.length) return next;

  const virtualRating = action === "like" ? 5.0 : 1.5;
  const target = (virtualRating / 5) * 100;
  const learningRate = action === "like" ? 0.35 : 0.45;
  const genreWeight = 1 / Math.sqrt(genreIds.length);

  genreIds.forEach((genre) => {
    const current = next[genre] ?? 0;
    next[genre] = clampPreference(current + (target - current) * learningRate * genreWeight);
  });

  return next;
}

function toRecommendation(movie: CatalogMovie, ratio: number): Recommendation {
  return {
    movieId: movie.movieId,
    title: movie.title,
    ratio: Math.min(100, Math.max(0, Number(ratio.toFixed(1)))),
    genres: movie.genres,
    keywords: movie.keywords.slice(0, 8),
    imdbId: movie.imdbId,
    posterPath: movie.posterPath,
  };
}

export function createRegisteredProfile(id: string, preferences: unknown): UserProfile {
  return {
    id,
    preferences: normalizePreferences(preferences),
    history: {},
    neighbors: [],
  };
}

export async function loadCatalog() {
  catalogCache ??= readFile(processedPath("movie_catalog.csv"), "utf8").then((csv) => {
    const [headerLine, ...lines] = csv.trim().split(/\r?\n/);
    const headers = parseCsvLine(headerLine);

    return lines.map((line) => {
      const cells = parseCsvLine(line);
      const row = Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""]));

      const movieId = Number(row.movieId);

      return {
        movieId,
        title: repairText(row.titulo || "Sin título"),
        posterPath: POSTER_OVERRIDES[movieId] ?? row.poster_path ?? undefined,
        averageRating: Number(row.puntuacion_media || 0),
        votes: Number(row.votos || 0),
        internalGenres: parseNumberList(row.generos_internos).map((value) => Math.trunc(value)),
        genres: parseStringList(row.generos_SP).map(repairText),
        keywords: parseStringList(row.keywords_list).map(repairText),
        imdbId: row.imdb_id || String(row.imdbId || ""),
      };
    }).filter((movie) => Number.isFinite(movie.movieId) && movie.internalGenres.length > 0);
  });

  return catalogCache;
}

export async function loadProfiles() {
  profilesCache ??= readFile(processedPath("user_profiles.json"), "utf8").then((json) => JSON.parse(json) as ProfilesMap);
  return profilesCache;
}

function selectTopPreferences(preferences: number[]) {
  const candidates = preferences
    .map((value, index) => ({ index, value }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, TOP_PREFS_MAX);

  if (!candidates.length) return GENRES.map(() => 0);

  const threshold = candidates[0].value * LOW_THRESHOLD_RATIO;
  let selected = candidates.filter((item) => item.value >= threshold);
  if (selected.length < TOP_PREFS_MIN) selected = candidates.slice(0, TOP_PREFS_MIN);

  const result = GENRES.map(() => 0);
  selected.forEach((item) => {
    result[item.index] = item.value;
  });
  return result;
}

function computeContentRatio(selected: number[], movie: CatalogMovie) {
  const matching = movie.internalGenres.map((genre) => selected[genre] ?? 0).filter((value) => value > 0);

  if (!matching.length) return 0;

  const avgPref = matching.reduce((sum, value) => sum + value, 0) / matching.length;
  const matchRatio = matching.length / movie.internalGenres.length;
  const quality = movie.averageRating * 10;
  const voteConfidence = Math.min(1, Math.log1p(movie.votes) / Math.log1p(VOTE_CONFIDENCE_BASE));

  return avgPref * 0.5 + quality * voteConfidence * 0.3 + matchRatio * 100 * 0.2;
}

function recommendContentBased(profile: UserProfile, catalog: CatalogMovie[], n: number) {
  const selected = selectTopPreferences(normalizePreferences(profile.preferences));
  const selectedGenres = new Set(selected.map((value, index) => (value > 0 ? index : -1)).filter((index) => index >= 0));
  const history = new Set(Object.keys(profile.history ?? {}));

  if (!selectedGenres.size) return [];

  const ranked = catalog
    .filter((movie) => movie.internalGenres.some((genre) => selectedGenres.has(genre)))
    .filter((movie) => !history.has(String(movie.movieId)))
    .map((movie) => ({ movie, ratio: computeContentRatio(selected, movie) }))
    .filter((item) => item.ratio >= 35)
    .sort((a, b) => b.ratio - a.ratio);

  return finalizeRankedMovies(ranked, n);
}

function finalizeRankedMovies(items: Array<{ movie: CatalogMovie; ratio: number }>, n: number) {
  return items.slice(0, n).map((item) => toRecommendation(item.movie, item.ratio));
}

function recommendCollaborative(profile: UserProfile, profiles: ProfilesMap, catalog: CatalogMovie[], n: number) {
  const neighbors = profile.neighbors ?? [];
  const history = new Set(Object.keys(profile.history ?? {}));
  const scores = new Map<string, Array<[number, number]>>();
  const selected = selectTopPreferences(normalizePreferences(profile.preferences));
  const hasPreferences = selected.some((value) => value > 0);

  neighbors.forEach(([neighborId, affinity]) => {
    if (affinity <= 50) return;
    const neighbor = profiles[String(neighborId)];
    if (!neighbor?.history) return;

    Object.entries(neighbor.history).forEach(([movieId, rating]) => {
      if (rating < FAVORABLE_THRESHOLD || history.has(movieId)) return;
      const current = scores.get(movieId) ?? [];
      current.push([affinity, rating]);
      scores.set(movieId, current);
    });
  });

  const catalogById = new Map(catalog.map((movie) => [String(movie.movieId), movie]));

  return finalizeRankedMovies(Array.from(scores.entries())
    .map(([movieId, values]) => {
      const numerator = values.reduce((sum, [affinity, rating]) => sum + affinity * rating, 0);
      const denominator = values.reduce((sum, [affinity]) => sum + Math.abs(affinity), 0);
      const movie = catalogById.get(movieId);
      if (!movie) return null;

      const neighborRatio = denominator ? (numerator / denominator / 5) * 100 : 0;
      const contentRatio = hasPreferences ? computeContentRatio(selected, movie) : 0;
      if (hasPreferences && contentRatio <= 0) return null;

      return {
        movie,
        ratio: hasPreferences ? neighborRatio * 0.65 + contentRatio * 0.35 : neighborRatio,
      };
    })
    .filter((item): item is { movie: CatalogMovie; ratio: number } => item !== null)
    .sort((a, b) => b.ratio - a.ratio)
    .filter((item) => item.ratio >= 35), n);
}

function computeHybridWeights(profile: UserProfile): [number, number] {
  const selected = selectTopPreferences(normalizePreferences(profile.preferences));
  const selectedValues = selected.filter((v) => v > 0);

  let contentConfidence = 0;
  if (selectedValues.length) {
    const prefQuantity = Math.min(1, selectedValues.length / TOP_PREFS_MIN);
    const prefStrength = selectedValues.reduce((s, v) => s + v, 0) / (selectedValues.length * 100);
    contentConfidence = prefQuantity * prefStrength;
  }

  const positiveNeighbors = (profile.neighbors ?? [])
    .filter(([, a]) => a > 50)
    .map(([, a]) => a);
  let collaborativeConfidence = 0;
  if (positiveNeighbors.length) {
    const neighborQuantity = Math.min(1, positiveNeighbors.length / NUM_NEIGHBORS);
    const neighborStrength =
      positiveNeighbors.reduce((s, a) => s + (a - 50) / 50, 0) / positiveNeighbors.length;
    collaborativeConfidence = neighborQuantity * neighborStrength;
  }

  const total = contentConfidence + collaborativeConfidence;
  if (total === 0) return [0.5, 0.5];
  return [contentConfidence / total, collaborativeConfidence / total];
}

function recommendHybrid(profile: UserProfile, profiles: ProfilesMap, catalog: CatalogMovie[], n: number) {
  const [alpha, beta] = computeHybridWeights(profile);
  const candidateCount = Math.max(n * 5, 50);
  const content = recommendContentBased(profile, catalog, candidateCount);
  const collaborative = recommendCollaborative(profile, profiles, catalog, candidateCount);
  const combined = new Map<number, Recommendation & { ratioCb: number; ratioCf: number }>();

  content.forEach((item) => combined.set(item.movieId, { ...item, ratioCb: item.ratio, ratioCf: 0 }));
  collaborative.forEach((item) => {
    const existing = combined.get(item.movieId);
    if (existing) {
      existing.ratioCf = item.ratio;
    } else {
      combined.set(item.movieId, { ...item, ratioCb: 0, ratioCf: item.ratio });
    }
  });

  return Array.from(combined.values())
    .map((item) => {
      const { ratioCb, ratioCf, ...recommendation } = item;
      const ratio = alpha * ratioCb + beta * ratioCf;

      return { ...recommendation, ratio: Number(Math.min(100, ratio).toFixed(1)) };
    })
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, n);
}

export function recommendForProfile(profile: UserProfile, profiles: ProfilesMap, catalog: CatalogMovie[], technique: Technique, n: number) {
  if (technique === "SRC") return recommendCollaborative(profile, profiles, catalog, n);
  if (technique === "HIBRIDO") return recommendHybrid(profile, profiles, catalog, n);
  return recommendContentBased(profile, catalog, n);
}

export function recommendForGroup(groupProfiles: UserProfile[], profiles: ProfilesMap, catalog: CatalogMovie[], technique: Technique, n: number) {
  const groupHistory = new Set(groupProfiles.flatMap((profile) => Object.keys(profile.history ?? {})));
  const scores = new Map<number, { points: number; item: Recommendation; ratioSum: number; userCount: number }>();
  const nUsers = groupProfiles.length;

  groupProfiles.forEach((profile) => {
    const recs = recommendForProfile(profile, profiles, catalog, technique, n * 5);
    if (!recs.length) return;
    const minRatio = Math.min(...recs.map((item) => item.ratio));

    recs.forEach((item) => {
      if (groupHistory.has(String(item.movieId))) return;
      const previous = scores.get(item.movieId);
      scores.set(item.movieId, {
        item: previous?.item ?? item,
        points: (previous?.points ?? 0) + (item.ratio - minRatio),
        ratioSum: (previous?.ratioSum ?? 0) + item.ratio,
        userCount: (previous?.userCount ?? 0) + 1,
      });
    });
  });

  return Array.from(scores.values())
    .sort((a, b) => b.points - a.points)
    .slice(0, n)
    .map((entry) => {
      const avgRatio = entry.ratioSum / entry.userCount;
      const coverage = entry.userCount / nUsers;
      return { ...entry.item, ratio: Number((avgRatio * coverage).toFixed(1)) };
    })
    .sort((a, b) => b.ratio - a.ratio);
}
