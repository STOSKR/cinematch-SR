import ast

import numpy as np
import pandas as pd

TOP_PREFS_MIN = 5
TOP_PREFS_MAX = 8
LOW_THRESHOLD_RATIO = 0.4
VOTE_CONFIDENCE_BASE = 1000


def select_top_preferences(preferences: list[float],
                           min_prefs: int = TOP_PREFS_MIN,
                           max_prefs: int = TOP_PREFS_MAX) -> list[float]:
    indexed = sorted(enumerate(preferences), key=lambda x: x[1], reverse=True)

    candidates = [(i, v) for i, v in indexed if v > 0][:max_prefs]

    if not candidates:
        return [0.0] * len(preferences)

    max_val = candidates[0][1]
    threshold = max_val * LOW_THRESHOLD_RATIO

    filtered = [(i, v) for i, v in candidates if v >= threshold]
    if len(filtered) < min_prefs:
        filtered = candidates[:min_prefs]

    selected = [0.0] * len(preferences)
    for i, v in filtered:
        selected[i] = v
    return selected


def _parse_list_column(val):
    if isinstance(val, list):
        return val
    if isinstance(val, str):
        try:
            return ast.literal_eval(val)
        except (ValueError, SyntaxError):
            return []
    return []


def compute_item_ratio(selected_prefs: list[float], movie_genres: list[int],
                       puntuacion_media: float, votos: int) -> float:
    if not movie_genres:
        return 0.0

    matching = [selected_prefs[g] for g in movie_genres if g < len(selected_prefs) and selected_prefs[g] > 0]

    if not matching:
        return 0.0

    avg_pref = np.mean(matching)
    match_ratio = len(matching) / len(movie_genres)

    quality = puntuacion_media * 10

    vote_conf = min(1.0, np.log1p(votos) / np.log1p(VOTE_CONFIDENCE_BASE))

    ratio = avg_pref * 0.5 + quality * vote_conf * 0.3 + match_ratio * 100 * 0.2
    return round(ratio, 2)


def recommend_content_based(user_profile: dict, catalog: pd.DataFrame,
                            n: int = 10) -> list[dict]:
    preferences = user_profile["preferences"]
    history = set(user_profile.get("history", {}).keys())

    selected = select_top_preferences(preferences)
    selected_genre_ids = {i for i, v in enumerate(selected) if v > 0}

    if not selected_genre_ids:
        return []

    df = catalog.copy()
    df["generos_internos"] = df["generos_internos"].apply(_parse_list_column)
    df["keywords_list"] = df["keywords_list"].apply(
        lambda x: _parse_list_column(x) if isinstance(x, (str, list)) else []
    )

    df = df[df["generos_internos"].apply(
        lambda gs: any(g in selected_genre_ids for g in gs)
    )]

    df = df[~df["movieId"].astype(str).isin(history)]

    if df.empty:
        return []

    df = df.copy()
    df["ratio"] = df.apply(
        lambda row: compute_item_ratio(
            selected, row["generos_internos"],
            float(row.get("puntuacion_media", 0)),
            int(row.get("votos", 0)),
        ),
        axis=1,
    )

    df = df.sort_values("ratio", ascending=False).head(n)

    results = []
    for _, row in df.iterrows():
        results.append({
            "movieId": int(row["movieId"]),
            "titulo": row.get("titulo", ""),
            "ratio": row["ratio"],
            "puntuacion_media": row.get("puntuacion_media", 0),
            "votos": int(row.get("votos", 0)),
            "generos_SP": _parse_list_column(row.get("generos_SP", [])),
            "generos_internos": row["generos_internos"],
            "keywords": row.get("keywords_list", []),
            "poster_path": row.get("poster_path", ""),
            "imdbId": row.get("imdbId", ""),
        })

    return results
