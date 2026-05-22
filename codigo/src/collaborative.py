import ast

import numpy as np
import pandas as pd

from src.data import FAVORABLE_THRESHOLD

NUM_NEIGHBORS = 50


def _pearson_correlation(v1: list[float], v2: list[float]) -> float:
    a = np.array(v1, dtype=float)
    b = np.array(v2, dtype=float)

    if np.std(a) < 1e-10 or np.std(b) < 1e-10:
        return 0.0

    corr = np.corrcoef(a, b)[0, 1]
    if np.isnan(corr):
        return 0.0
    return float(corr)


def pearson_to_affinity(pearson: float) -> float:
    return round((pearson + 1) * 50, 2)


def compute_neighbors(user_id: str, user_prefs: list[float],
                      all_profiles: dict, n_neighbors: int = NUM_NEIGHBORS) -> list[list]:
    similarities = []
    for other_id, other_profile in all_profiles.items():
        if str(other_id) == str(user_id):
            continue
        pearson = _pearson_correlation(user_prefs, other_profile["preferences"])
        affinity = pearson_to_affinity(pearson)
        similarities.append([str(other_id), affinity])

    similarities.sort(key=lambda x: x[1], reverse=True)
    return similarities[:n_neighbors]


def compute_all_neighbors(profiles: dict, n_neighbors: int = NUM_NEIGHBORS) -> dict:
    print("  Calculando vecinos para todos los usuarios...")

    user_ids = list(profiles.keys())
    n_users = len(user_ids)
    pref_matrix = np.array([profiles[uid]["preferences"] for uid in user_ids])

    means = pref_matrix.mean(axis=1, keepdims=True)
    stds = pref_matrix.std(axis=1, keepdims=True)
    stds[stds < 1e-10] = 1
    normalized = (pref_matrix - means) / stds

    corr_matrix = (normalized @ normalized.T) / pref_matrix.shape[1]

    for i, uid in enumerate(user_ids):
        correlations = corr_matrix[i]
        correlations[i] = -np.inf

        top_indices = np.argsort(correlations)[::-1][:n_neighbors]

        neighbors = []
        for j in top_indices:
            affinity = pearson_to_affinity(float(correlations[j]))
            neighbors.append([user_ids[j], affinity])

        profiles[uid]["neighbors"] = neighbors

    print(f"  Vecinos calculados para {n_users} usuarios")
    return profiles


def _parse_list_column(val):
    if isinstance(val, list):
        return val
    if isinstance(val, str):
        try:
            return ast.literal_eval(val)
        except (ValueError, SyntaxError):
            return []
    return []


def recommend_collaborative(user_profile: dict, all_profiles: dict,
                            catalog: pd.DataFrame, n: int = 10) -> list[dict]:
    neighbors = user_profile.get("neighbors", [])
    if not neighbors:
        return []

    history = set(user_profile.get("history", {}).keys())

    item_scores: dict[str, list[tuple[float, float]]] = {}

    for neighbor_id, affinity in neighbors:
        if affinity <= 50:
            continue
        neighbor = all_profiles.get(str(neighbor_id))
        if neighbor is None:
            continue

        for movie_id_str, rating in neighbor["history"].items():
            if rating < FAVORABLE_THRESHOLD:
                continue
            if movie_id_str in history:
                continue
            if movie_id_str not in item_scores:
                item_scores[movie_id_str] = []
            item_scores[movie_id_str].append((affinity, rating))

    if not item_scores:
        return []

    MIN_NEIGHBOR_VOTES = 3
    recommendations = []
    for movie_id_str, scores in item_scores.items():
        numerator = sum(aff * rat for aff, rat in scores)
        denominator = sum(abs(aff) for aff, _ in scores)
        if denominator == 0:
            continue
        weighted_rating = numerator / denominator
        vote_confidence = min(1.0, len(scores) / MIN_NEIGHBOR_VOTES)
        ratio = round((weighted_rating / 5.0) * 100 * vote_confidence, 2)
        recommendations.append((movie_id_str, ratio))

    recommendations.sort(key=lambda x: x[1], reverse=True)
    top_n = recommendations[:n]

    df = catalog.copy()
    df["movieId_str"] = df["movieId"].astype(str)
    df = df.set_index("movieId_str")

    results = []
    for movie_id_str, ratio in top_n:
        if movie_id_str in df.index:
            row = df.loc[movie_id_str]
            results.append({
                "movieId": int(movie_id_str),
                "titulo": row.get("titulo", ""),
                "ratio": ratio,
                "puntuacion_media": row.get("puntuacion_media", 0),
                "votos": int(row.get("votos", 0)),
                "generos_SP": _parse_list_column(row.get("generos_SP", [])),
                "generos_internos": _parse_list_column(row.get("generos_internos", [])),
                "keywords": _parse_list_column(row.get("keywords_list", [])) if pd.notna(row.get("keywords_list")) else [],
                "poster_path": row.get("poster_path", ""),
                "imdbId": row.get("imdbId", ""),
            })
        else:
            results.append({
                "movieId": int(movie_id_str),
                "titulo": "Desconocida",
                "ratio": ratio,
            })

    return results
