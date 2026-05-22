import { GENRES } from "@/lib/genres";
import { topGenresFromPreferences } from "@/lib/preferences";

type TasteProfileProps = {
  title: string;
  preferences: number[];
  emptyLabel?: string;
  compact?: boolean;
};

export function TasteProfile({
  title,
  preferences,
  emptyLabel = "Aún no hay gustos guardados.",
  compact = false,
}: TasteProfileProps) {
  const topGenres = topGenresFromPreferences(preferences, compact ? 3 : 6);
  const rows = topGenres.length
    ? topGenres
    : GENRES.slice(0, compact ? 3 : 6).map((genre) => ({ genre, value: 0 }));

  return (
    <section className={compact ? "taste-card compact" : "taste-card"}>
      <div className="taste-card-head">
        <span>Perfil</span>
        <strong>{title}</strong>
      </div>

      {topGenres.length ? (
        <div className="taste-chips" aria-label="Géneros dominantes">
          {topGenres.slice(0, 3).map((item) => (
            <span className="tag warm" key={item.genre}>
              {item.genre}
            </span>
          ))}
        </div>
      ) : (
        <p className="muted">{emptyLabel}</p>
      )}

      <div className="taste-meter">
        {rows.map((item) => (
          <div className="meter-row" key={item.genre}>
            <span>{item.genre}</span>
            <span className="meter-track">
              <span className="meter-fill" style={{ transform: `scaleX(${item.value / 100})` }} />
            </span>
            <span>{item.value}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
