export type Technique = "SRBC" | "SRC" | "HIBRIDO";
export type RecommendationFeedbackAction = "like" | "dislike";

export type Recommendation = {
  movieId: number;
  title: string;
  ratio: number;
  genres: string[];
  keywords: string[];
  imdbId: string;
  posterPath?: string;
};

export const demoRecommendations: Recommendation[] = [
  {
    movieId: 680,
    title: "Pulp Fiction",
    ratio: 93.4,
    genres: ["Crimen", "Drama"],
    keywords: ["nonlinear", "hitman", "cult film"],
    imdbId: "tt0110912",
    posterPath: "/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg",
  },
  {
    movieId: 550,
    title: "Fight Club",
    ratio: 89.1,
    genres: ["Drama"],
    keywords: ["insomnia", "identity", "underground"],
    imdbId: "tt0137523",
    posterPath: "/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg",
  },
  {
    movieId: 27205,
    title: "Inception",
    ratio: 87.6,
    genres: ["Acción", "Ciencia ficción", "Suspense"],
    keywords: ["dream", "heist", "subconscious"],
    imdbId: "tt1375666",
    posterPath: "/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg",
  },
  {
    movieId: 603,
    title: "The Matrix",
    ratio: 85.9,
    genres: ["Acción", "Ciencia ficción"],
    keywords: ["simulation", "chosen one", "cyberpunk"],
    imdbId: "tt0133093",
    posterPath: "/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg",
  },
];

export const techniqueLabels: Record<Technique, string> = {
  SRBC: "Basado en contenido",
  SRC: "Colaborativo",
  HIBRIDO: "Híbrido",
};

export const demoEvaluation = [
  { technique: "SRBC", precision: 0.31, recall: 0.18, f1: 0.23, mae: 0.82 },
  { technique: "SRC", precision: 0.28, recall: 0.22, f1: 0.25, mae: 0.76 },
  { technique: "HIBRIDO", precision: 0.34, recall: 0.24, f1: 0.28, mae: 0.69 },
];
