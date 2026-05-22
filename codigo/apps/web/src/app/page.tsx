import Link from "next/link";
import { ArrowRight, Heart, Play, SlidersHorizontal, UsersRound } from "lucide-react";
import { MoviePoster } from "@/components/MoviePoster";
import { demoRecommendations } from "@/lib/demo-data";

function posterUrl(path?: string) {
  return path ? `https://image.tmdb.org/t/p/w500${path}` : "";
}

export default async function HomePage() {
  const featured = demoRecommendations.slice(0, 3);

  return (
    <>
      <section className="hero streaming-hero">
        <div className="hero-copy">
          <p className="eyebrow">CineMatch</p>
          <h1>Encuentra qué ver sin discutir media hora.</h1>
          <div className="hero-actions">
            <Link className="button" href="/recommend">
              <Play size={18} />
              Ver mi fila
            </Link>
            <Link className="button secondary" href="/group">
              <UsersRound size={18} />
              Noche en grupo
            </Link>
          </div>
        </div>

        <div className="cinema-stack" aria-hidden="true">
          {featured.map((movie, index) => (
            <div
              className={index === 0 ? "poster-card large" : index === 1 ? "poster-card mid" : "poster-card small"}
              key={movie.movieId}
            >
              <MoviePoster
                src={posterUrl(movie.posterPath)}
                alt=""
                width={500}
                height={750}
                sizes={index === 0 ? "(max-width: 640px) 62vw, 310px" : "(max-width: 640px) 42vw, 230px"}
                priority={index === 0}
              />
            </div>
          ))}
        </div>
      </section>

      <section className="home-actions section" aria-label="Accesos principales">
        <Link className="home-action primary-action" href="/recommend">
          <span className="flow-icon"><Heart size={20} /></span>
          <strong>Usuario</strong>
          <span>Elige un perfil y mira por qué encajan las películas.</span>
          <ArrowRight size={18} />
        </Link>
        <Link className="home-action" href="/group">
          <span className="flow-icon"><UsersRound size={20} /></span>
          <strong>Grupo</strong>
          <span>Junta gustos y prepara una fila común.</span>
          <ArrowRight size={18} />
        </Link>
        <Link className="home-action" href="/preferences">
          <span className="flow-icon"><SlidersHorizontal size={20} /></span>
          <strong>Mi perfil</strong>
          <span>Guarda tus gustos para recibir una fila propia.</span>
          <ArrowRight size={18} />
        </Link>
      </section>

    </>
  );
}
