import { RecommendationWorkbench } from "@/components/RecommendationWorkbench";
import { createSupabaseServerClient, getSessionUser } from "@/lib/supabase/server";
import { normalizePreferences, topGenresFromPreferences } from "@/lib/preferences";
import { loadDatasetUsers } from "@/lib/users";

type ProfileRow = {
  preferences: unknown;
};

export default async function RecommendPage({
  searchParams,
}: {
  searchParams: Promise<{ registered?: string }>;
}) {
  const params = await searchParams;
  const [users, user, supabase] = await Promise.all([
    loadDatasetUsers(),
    getSessionUser(),
    createSupabaseServerClient(),
  ]);

  const registeredProfile = user && supabase
    ? await supabase
      .from("profiles")
      .select("preferences")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        const profile = data as ProfileRow | null;
        const preferences = normalizePreferences(profile?.preferences ?? user.user_metadata?.preferences);

        return {
          id: user.id,
          label: "Mi perfil",
          preferences,
          topGenres: topGenresFromPreferences(preferences).map((item) => item.genre),
        };
      })
    : null;

  return (
    <>
      <p className="eyebrow">Usuario</p>
      <h1>Tu fila para esta noche.</h1>
      {params.registered ? (
        <p className="status">Perfil creado. Si tu cuenta pide confirmación, revisa el email antes de entrar.</p>
      ) : null}
      <RecommendationWorkbench
        initialUsers={users}
        hasSession={Boolean(user)}
        initialRegisteredProfile={registeredProfile ?? undefined}
      />
    </>
  );
}
