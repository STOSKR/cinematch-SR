import { ExternalLink, Info, Star, ThumbsDown, ThumbsUp } from "lucide-react";
import type { Recommendation, RecommendationFeedbackAction, Technique } from "@/lib/demo-data";
import { MoviePoster } from "@/components/MoviePoster";

function posterUrl(path?: string) {
  if (!path) return null;
  return `https://image.tmdb.org/t/p/w342${path}`;
}

function explanation(item: Recommendation, technique: Technique, activeGenres: string[]) {
  const movieGenres = item.genres.slice(0, 2);
  const shared = movieGenres.filter((genre) => activeGenres.includes(genre));
  const genreText = (shared.length ? shared : movieGenres).join(" y ");
  const keyword = item.keywords[0];

  if (technique === "SRC") {
    return `Otros perfiles cercanos han empujado esta película hacia arriba${genreText ? `, especialmente por ${genreText}` : ""}.`;
  }

  if (technique === "SRBC") {
    return `Entra en la lista porque conecta con ${genreText || "tus géneros principales"}${keyword ? ` y con pistas como ${keyword}` : ""}.`;
  }

  return `Combina tus gustos por ${genreText || "este tipo de cine"} con señales de personas parecidas.`;
}

function scoreLevel(ratio: number) {
  return Math.max(0, Math.min(100, Math.round(ratio)));
}

export function RecommendationList({
  items,
  isLoading = false,
  technique = "HIBRIDO",
  activeGenres = [],
  onFeedback,
  feedbackMovieId = null,
  feedbackAction = null,
  feedbackPending = false,
}: {
  items: Recommendation[];
  isLoading?: boolean;
  technique?: Technique;
  activeGenres?: string[];
  onFeedback?: (item: Recommendation, action: RecommendationFeedbackAction) => void;
  feedbackMovieId?: number | null;
  feedbackAction?: RecommendationFeedbackAction | null;
  feedbackPending?: boolean;
}) {
  if (isLoading && !items.length) {
    return (
      <div className="recommendations loading" aria-busy="true" aria-live="polite">
        {Array.from({ length: 4 }).map((_, index) => (
          <article className="movie-row cinematic skeleton" key={index}>
            <div className="poster poster-skeleton" />
            <div className="skeleton-content">
              <div className="skeleton-line title" />
              <div className="skeleton-line body" />
              <div className="skeleton-chips">
                <span className="skeleton-chip" />
                <span className="skeleton-chip" />
              </div>
            </div>
            <div className="skeleton-score">
              <div className="skeleton-line score" />
              <div className="skeleton-line stars" />
            </div>
          </article>
        ))}
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="empty-state cinema-empty">
        <Info size={20} />
        <strong>Aún no hay películas en la fila</strong>
        <span>Cuando pulses ver películas, aquí aparecerán con afinidad y motivo.</span>
      </div>
    );
  }

  return (
    <div className="recommendations">
      {items.map((item, index) => {
        const image = posterUrl(item.posterPath);
        const score = scoreLevel(item.ratio);
        const isFeedbackActive = feedbackMovieId === item.movieId;
        const isFeedbackPending = isFeedbackActive && feedbackPending;

        return (
          <article className="movie-row cinematic reveal-item" key={item.movieId} style={{ animationDelay: `${index * 45}ms` }}>
            <div className="ranking">#{index + 1}</div>
            <div className="poster large-poster">
              <MoviePoster
                src={image ?? undefined}
                alt=""
                width={118}
                height={177}
                sizes="118px"
                fallbackLabel="Sin poster"
              />
            </div>

            <div className="movie-copy">
              <div className="movie-title">
                <h3>{item.title}</h3>
                <span className="soft-pill">{item.movieId}</span>
              </div>
              <div className="tags">
                {item.genres.slice(0, 4).map((genre) => (
                  <span className={activeGenres.includes(genre) ? "tag warm" : "tag"} key={genre}>
                    {genre}
                  </span>
                ))}
              </div>
              <p className="movie-reason">{explanation(item, technique, activeGenres)}</p>
              <details className="movie-details">
                <summary>Ver pistas</summary>
                <p className="muted">Keywords: {item.keywords.slice(0, 6).join(", ") || "sin keywords destacadas"}</p>
                <a href={`https://www.imdb.com/title/${item.imdbId}`} target="_blank" rel="noreferrer">
                  Abrir en IMDb <ExternalLink size={13} />
                </a>
              </details>
            </div>

            <div className="score">
              <strong>{item.ratio.toFixed(1)}</strong>
              <span>Afinidad</span>
              <span className="score-track">
                <span style={{ transform: `scaleX(${score / 100})` }} />
              </span>
              <span className="star-row" aria-hidden="true">
                {Array.from({ length: 5 }).map((_, starIndex) => (
                  <Star key={starIndex} size={14} fill={starIndex < Math.round(score / 20) ? "currentColor" : "none"} />
                ))}
              </span>
              {onFeedback ? (
                <div className="feedback-actions" aria-label={`Actualizar gustos para ${item.title}`}>
                  <button
                    className={feedbackAction === "like" && isFeedbackActive ? "feedback-button active" : "feedback-button"}
                    type="button"
                    onClick={() => onFeedback(item, "like")}
                    disabled={isFeedbackPending}
                    title="Me gusta"
                    aria-label={`Me gusta ${item.title}`}
                  >
                    <ThumbsUp size={15} />
                  </button>
                  <button
                    className={feedbackAction === "dislike" && isFeedbackActive ? "feedback-button active dislike" : "feedback-button dislike"}
                    type="button"
                    onClick={() => onFeedback(item, "dislike")}
                    disabled={isFeedbackPending}
                    title="No me gusta"
                    aria-label={`No me gusta ${item.title}`}
                  >
                    <ThumbsDown size={15} />
                  </button>
                </div>
              ) : null}
              {isFeedbackPending ? <span className="feedback-status">Actualizando gustos...</span> : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
