import { AuthMessage } from "@/components/AuthMessage";
import { AuthPrompt } from "@/components/AuthPrompt";
import { PreferencesForm } from "@/components/PreferencesForm";
import { createSupabaseServerClient, getSessionUser } from "@/lib/supabase/server";
import type { Recommendation } from "@/lib/demo-data";
import { GENRES } from "@/lib/genres";
import { loadCatalog, type CatalogMovie } from "@/lib/recommender";

type ProfileRow = {
  display_name: string | null;
  preferences: unknown;
};

function normalizePreferences(value: unknown) {
  const source = Array.isArray(value) ? value : [];

  return GENRES.map((_, index) => {
    const raw = Number(source[index] ?? 0);
    return Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
  });
}

function onboardingScore(movie: CatalogMovie) {
  const voteSignal = Math.min(1, Math.log1p(movie.votes) / Math.log1p(2500));
  return movie.averageRating * 10 * 0.62 + voteSignal * 38;
}

function buildOnboardingMovies(catalog: CatalogMovie[]): Recommendation[] {
  const genreUse = new Map<string, number>();
  const selected: Recommendation[] = [];

  catalog
    .filter((movie) => movie.posterPath && movie.genres.length)
    .sort((a, b) => onboardingScore(b) - onboardingScore(a))
    .forEach((movie) => {
      if (selected.length >= 32) return;

      const mainGenres = movie.genres.slice(0, 3);
      const saturated = mainGenres.length > 0 && mainGenres.every((genre) => (genreUse.get(genre) ?? 0) >= 7);
      if (saturated) return;

      mainGenres.forEach((genre) => genreUse.set(genre, (genreUse.get(genre) ?? 0) + 1));
      selected.push({
        movieId: movie.movieId,
        title: movie.title,
        ratio: Number(Math.min(99, onboardingScore(movie)).toFixed(1)),
        genres: movie.genres,
        keywords: movie.keywords.slice(0, 8),
        imdbId: movie.imdbId,
        posterPath: movie.posterPath,
      });
    });

  return selected;
}

export default async function PreferencesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const params = await searchParams;
  const user = await getSessionUser();
  const supabase = await createSupabaseServerClient();

  if (!user || !supabase) {
    return (
      <section className="auth-required-shell">
        <div className="auth-required-copy">
          <p className="eyebrow">Mi perfil</p>
          <h1>Entra para guardar tus gustos.</h1>
          <p className="lead">Tu perfil guarda preferencias, historial y ajustes personales. Puedes seguir usando perfiles demo desde Usuario.</p>
        </div>
        <div className="auth-required-panel">
          <AuthMessage error={!supabase ? "supabase" : "session"} />
          <AuthPrompt />
        </div>
      </section>
    );
  }

  const [{ data }, catalog] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, preferences")
      .eq("id", user.id)
      .maybeSingle(),
    loadCatalog(),
  ]);

  const profile = data as ProfileRow | null;
  const displayName = profile?.display_name ?? user.user_metadata?.display_name ?? "";
  const preferences = normalizePreferences(profile?.preferences ?? user.user_metadata?.preferences);
  const onboardingMovies = buildOnboardingMovies(catalog);

  return (
    <>
      <p className="eyebrow">Mi perfil</p>
      <h1>Ajusta lo que te apetece ver.</h1>
      <AuthMessage error={params.error} />
      {params.saved ? <p className="status">Preferencias guardadas.</p> : null}
      <PreferencesForm
        initialDisplayName={displayName}
        initialPreferences={preferences}
        onboardingMovies={onboardingMovies}
      />
    </>
  );
}
