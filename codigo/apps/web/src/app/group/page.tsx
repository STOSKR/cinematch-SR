import { GroupWorkbench } from "@/components/GroupWorkbench";
import { createSupabaseServerClient, getSessionUser } from "@/lib/supabase/server";
import { normalizePreferences, topGenresFromPreferences } from "@/lib/preferences";
import { loadDatasetUsers } from "@/lib/users";

type ProfileRow = {
  preferences: unknown;
};

export default async function GroupPage() {
  const [users, user, supabase] = await Promise.all([
    loadDatasetUsers(),
    getSessionUser(),
    createSupabaseServerClient(),
  ]);

  const registeredUser = user && supabase
    ? await supabase
      .from("profiles")
      .select("preferences")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        const profile = data as ProfileRow | null;
        const preferences = normalizePreferences(profile?.preferences ?? user.user_metadata?.preferences);

        if (!preferences.some((value) => value > 0)) return null;

        return {
          id: "registered:self",
          label: "Mi perfil",
          preferences,
          topGenres: topGenresFromPreferences(preferences).map((item) => item.genre),
        };
      })
    : null;

  return (
    <>
      <p className="eyebrow">Grupo</p>
      <h1>Una fila que no rompe la noche.</h1>
      <GroupWorkbench initialUsers={users} registeredUser={registeredUser ?? undefined} />
    </>
  );
}
