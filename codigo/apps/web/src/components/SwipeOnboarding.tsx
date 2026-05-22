"use client";

import Link from "next/link";
import { Heart, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MoviePoster } from "@/components/MoviePoster";
import { demoRecommendations } from "@/lib/demo-data";
import type { Recommendation } from "@/lib/demo-data";
import { GENRES } from "@/lib/genres";

type Direction = "left" | "right";

type SwipeOnboardingProps = {
  movies?: Recommendation[];
  initialPreferences?: number[];
  onPreferencesChange?: (preferences: number[]) => void;
  completeTitle?: string;
  completeDescription?: string;
  completionLabel?: string;
  completionHref?: string;
  completionType?: "link" | "submit";
  completionDisabled?: boolean;
  sideEyebrow?: string;
  sideTitle?: string;
  sideDescription?: string;
};

function posterUrl(path?: string) {
  return path ? `https://image.tmdb.org/t/p/w500${path}` : "";
}

function preferencesToTaste(preferences: number[] = []) {
  return Object.fromEntries(
    GENRES.map((genre, index) => {
      const raw = Number(preferences[index] ?? 0);
      const value = Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
      return [genre, value];
    }),
  ) as Record<string, number>;
}

function tasteToPreferences(taste: Record<string, number>) {
  return GENRES.map((genre) => {
    const raw = Number(taste[genre] ?? 0);
    return Number.isFinite(raw) ? Math.min(100, Math.max(0, Math.round(raw))) : 0;
  });
}

function clampTaste(value: number) {
  return Math.min(100, Math.max(0, Number(value.toFixed(1))));
}

function applyTasteFeedback(taste: Record<string, number>, genres: string[], direction: Direction) {
  const nextTaste = { ...taste };
  const knownGenres = Array.from(new Set(genres)).filter((genre) => GENRES.includes(genre));
  if (!knownGenres.length) return nextTaste;

  const target = direction === "right" ? 100 : 0;
  const learningRate = direction === "right" ? 0.35 : 0.45;
  const genreWeight = 1 / Math.sqrt(knownGenres.length);

  knownGenres.forEach((genre) => {
    const current = Number(nextTaste[genre] ?? 0);
    nextTaste[genre] = clampTaste(current + (target - current) * learningRate * genreWeight);
  });

  return nextTaste;
}

const onboardingDeck: Recommendation[] = [
  ...demoRecommendations,
  {
    movieId: 13,
    title: "Forrest Gump",
    ratio: 82.4,
    genres: ["Drama", "Romance", "Comedia"],
    keywords: ["life story", "friendship", "road"],
    imdbId: "tt0109830",
    posterPath: "/arw2vcBveWOVZr6pxd9XTd1TdQa.jpg",
  },
  {
    movieId: 671,
    title: "Harry Potter and the Philosopher's Stone",
    ratio: 80.7,
    genres: ["Aventura", "Fantasía", "Familiar"],
    keywords: ["magic", "school", "friendship"],
    imdbId: "tt0241527",
    posterPath: "/wuMc08IPKEatf9rnMNXvIDxqP4W.jpg",
  },
];

export function SwipeOnboarding({
  movies = [],
  initialPreferences = [],
  onPreferencesChange,
  completeTitle = "Ya tenemos una primera lectura de tus gustos.",
  completeDescription = "Este vector se puede guardar en tu perfil y usar como base para recomendar películas.",
  completionLabel = "Ver recomendaciones",
  completionHref = "/recommend",
  completionType = "link",
  completionDisabled = false,
  sideEyebrow = "Vector provisional",
  sideTitle = "Tus géneros suben o bajan con cada película.",
  sideDescription = "Esta es la versión usable del cuestionario inicial. Aceptar acerca tus gustos a sus géneros; rechazar los aleja de forma gradual.",
}: SwipeOnboardingProps) {
  const [index, setIndex] = useState(0);
  const [taste, setTaste] = useState(() => preferencesToTaste(initialPreferences));
  const [gone, setGone] = useState<Direction | null>(null);
  const [dragX, setDragX] = useState(0);
  const startX = useRef<number | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const deck = useMemo(() => (movies.length ? movies : onboardingDeck), [movies]);
  const current = deck[index];
  const next = deck[index + 1];
  const complete = index >= deck.length;

  useEffect(() => {
    onPreferencesChange?.(tasteToPreferences(taste));
  }, [onPreferencesChange, taste]);

  function resetTransform() {
    if (cardRef.current) {
      cardRef.current.style.transform = "";
    }
  }

  const topGenres = useMemo(() => {
    return Object.entries(taste)
      .sort((a, b) => b[1] - a[1])
      .filter(([, value]) => value > 0)
      .slice(0, 6);
  }, [taste]);

  function vote(direction: Direction) {
    if (!current) return;
    setGone(direction);

    setTaste((previous) => applyTasteFeedback(previous, current.genres, direction));

    window.setTimeout(() => {
      setIndex((value) => value + 1);
      setGone(null);
      setDragX(0);
      startX.current = null;
      resetTransform();
    }, 230);
  }

  function reset() {
    setIndex(0);
    setTaste(preferencesToTaste());
    setGone(null);
    setDragX(0);
    resetTransform();
  }

  return (
    <section className="swipe-stage section">
      <div>
        <div className="swipe-deck">
          {next ? (
            <article className="swipe-card next" aria-hidden="true">
              <MoviePoster src={posterUrl(next.posterPath)} alt="" width={500} height={750} />
            </article>
          ) : null}

          {complete ? (
            <article className="swipe-card">
              <div className="swipe-copy">
                <p className="eyebrow">Perfil listo</p>
                <h2>{completeTitle}</h2>
                <p className="muted">{completeDescription}</p>
                <div className="split-actions">
                  {completionType === "submit" ? (
                    <button className="button" type="submit" disabled={completionDisabled}>
                      {completionLabel}
                    </button>
                  ) : (
                    <Link className="button" href={completionHref}>
                      {completionLabel}
                    </Link>
                  )}
                  <button className="button secondary" type="button" onClick={reset}>
                    Repetir
                  </button>
                </div>
              </div>
            </article>
          ) : (
            <article
              ref={cardRef}
              className={[
                "swipe-card",
                gone === "left" ? "gone-left" : "",
                gone === "right" ? "gone-right" : "",
                dragX > 38 ? "drag-right" : "",
                dragX < -38 ? "drag-left" : "",
              ].join(" ")}
              onPointerDown={(event) => {
                startX.current = event.clientX;
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                if (startX.current === null) return;
                const offset = event.clientX - startX.current;
                setDragX(offset);
                if (!gone && cardRef.current) {
                  cardRef.current.style.transform = `translateX(${offset}px) rotate(${offset / 18}deg)`;
                }
              }}
              onPointerUp={() => {
                if (dragX > 110) vote("right");
                else if (dragX < -110) vote("left");
                else {
                  setDragX(0);
                  resetTransform();
                }
                startX.current = null;
              }}
            >
              <span className="swipe-badge skip">No me gusta</span>
              <span className="swipe-badge like">Me gusta</span>
              <MoviePoster src={posterUrl(current.posterPath)} alt="" width={500} height={750} priority />
              <div className="swipe-copy">
                <p className="eyebrow">
                  {index + 1} de {deck.length}
                </p>
                <h2>{current.title}</h2>
                <div className="tags">
                  {current.genres.map((genre) => (
                    <span className="tag" key={genre}>
                      {genre}
                    </span>
                  ))}
                </div>
                <p className="muted">Arrastra a la derecha si te apetece verla; a la izquierda si no encaja contigo.</p>
              </div>
            </article>
          )}
        </div>

        {!complete ? (
          <div className="swipe-controls" aria-label="Controles de cuestionario">
            <button className="round-action skip" type="button" onClick={() => vote("left")} title="No me gusta" aria-label="No me gusta">
              <X />
            </button>
            <button className="round-action" type="button" onClick={reset} title="Reiniciar" aria-label="Reiniciar">
              <RotateCcw />
            </button>
            <button className="round-action like" type="button" onClick={() => vote("right")} title="Me gusta" aria-label="Me gusta">
              <Heart />
            </button>
          </div>
        ) : null}
      </div>

      <aside className="panel">
        <p className="eyebrow">{sideEyebrow}</p>
        <h2>{sideTitle}</h2>
        <p className="lead">{sideDescription}</p>
        <div className="taste-meter">
          {(topGenres.length ? topGenres : GENRES.slice(0, 6).map((genre) => [genre, 0] as [string, number])).map(
            ([genre, value]) => (
              <div className="meter-row" key={genre}>
                <span>{genre}</span>
                <span className="meter-track">
                  <span className={`meter-fill meter-fill-${Math.min(100, Math.max(0, Math.round(value / 25) * 25))}`} />
                </span>
                <span>{Math.round(value)}</span>
              </div>
            ),
          )}
        </div>
      </aside>
    </section>
  );
}
