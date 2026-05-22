from __future__ import annotations

import argparse
import ast
import csv
import heapq
import json
import math
from pathlib import Path
from typing import Any

import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
PROCESSED_DIR = BASE_DIR / "data" / "processed"
OUTPUT_PATH = PROCESSED_DIR / "evaluation_metrics.csv"

TOP_PREFS_MIN = 5
TOP_PREFS_MAX = 8
LOW_THRESHOLD_RATIO = 0.4
VOTE_CONFIDENCE_BASE = 1000
FAVORABLE_THRESHOLD = 3.0
NUM_NEIGHBORS = 50
MIN_NEIGHBOR_VOTES = 3
TOP_K = 10


def parse_list(value: Any) -> list[Any]:
    if isinstance(value, list):
        return value
    if isinstance(value, str) and value.strip():
        try:
            parsed = ast.literal_eval(value)
        except (ValueError, SyntaxError):
            return []
        return parsed if isinstance(parsed, list) else []
    return []


def load_catalog() -> list[dict[str, Any]]:
    catalog = pd.read_csv(PROCESSED_DIR / "movie_catalog.csv", sep=";")
    movies: list[dict[str, Any]] = []

    for _, row in catalog.iterrows():
        genres = [int(value) for value in parse_list(row.get("generos_internos"))]
        if not genres:
            continue

        movies.append(
            {
                "movieId": int(row["movieId"]),
                "genres": genres,
                "average": float(row.get("puntuacion_media", 0) or 0),
                "votes": int(row.get("votos", 0) or 0),
            }
        )

    return movies


def load_profiles() -> dict[str, dict[str, Any]]:
    with open(PROCESSED_DIR / "user_profiles.json", encoding="utf-8") as file:
        return json.load(file)


def load_test_relevance() -> tuple[dict[str, set[str]], dict[str, dict[str, float]]]:
    test = pd.read_csv(PROCESSED_DIR / "test.csv", sep=";", decimal=",")
    relevant: dict[str, set[str]] = {}
    ratings: dict[str, dict[str, float]] = {}

    for _, row in test.iterrows():
        user_id = str(int(row["userId"]))
        movie_id = str(int(row["movieId"]))
        rating = float(row["rating"])

        ratings.setdefault(user_id, {})[movie_id] = rating
        if rating >= FAVORABLE_THRESHOLD:
            relevant.setdefault(user_id, set()).add(movie_id)

    return relevant, ratings


def select_top_preferences(preferences: list[float]) -> list[float]:
    indexed = sorted(enumerate(preferences), key=lambda item: item[1], reverse=True)
    candidates = [(index, value) for index, value in indexed if value > 0][:TOP_PREFS_MAX]

    if not candidates:
        return [0.0] * len(preferences)

    threshold = candidates[0][1] * LOW_THRESHOLD_RATIO
    selected_items = [(index, value) for index, value in candidates if value >= threshold]
    if len(selected_items) < TOP_PREFS_MIN:
        selected_items = candidates[:TOP_PREFS_MIN]

    selected = [0.0] * len(preferences)
    for index, value in selected_items:
        selected[index] = float(value)
    return selected


def content_ratio(selected: list[float], movie: dict[str, Any]) -> float:
    matching = [
        selected[genre]
        for genre in movie["genres"]
        if genre < len(selected) and selected[genre] > 0
    ]

    if not matching:
        return 0.0

    average_preference = sum(matching) / len(matching)
    match_ratio = len(matching) / len(movie["genres"])
    quality = movie["average"] * 10
    vote_confidence = min(1.0, math.log1p(movie["votes"]) / math.log1p(VOTE_CONFIDENCE_BASE))

    return average_preference * 0.5 + quality * vote_confidence * 0.3 + match_ratio * 100 * 0.2


def recommend_content(profile: dict[str, Any], catalog: list[dict[str, Any]], n: int) -> list[dict[str, float]]:
    selected = select_top_preferences([float(value) for value in profile.get("preferences", [])])
    selected_genres = {index for index, value in enumerate(selected) if value > 0}
    if not selected_genres:
        return []

    history = set(profile.get("history", {}).keys())
    ranked: list[dict[str, float]] = []

    for movie in catalog:
        movie_id = str(movie["movieId"])
        if movie_id in history:
            continue
        if not any(genre in selected_genres for genre in movie["genres"]):
            continue

        ratio = content_ratio(selected, movie)
        if ratio > 0:
            ranked.append({"movieId": movie_id, "ratio": ratio})

    return heapq.nlargest(n, ranked, key=lambda item: item["ratio"])


def recommend_collaborative(
    profile: dict[str, Any],
    profiles: dict[str, dict[str, Any]],
    available_movie_ids: set[str],
    n: int,
) -> list[dict[str, float]]:
    history = set(profile.get("history", {}).keys())
    scores: dict[str, list[tuple[float, float]]] = {}

    for neighbor_id, affinity in profile.get("neighbors", [])[:NUM_NEIGHBORS]:
        affinity = float(affinity)
        if affinity <= 50:
            continue

        neighbor = profiles.get(str(neighbor_id))
        if not neighbor:
            continue

        for movie_id, rating in neighbor.get("history", {}).items():
            rating = float(rating)
            if rating < FAVORABLE_THRESHOLD or movie_id in history or movie_id not in available_movie_ids:
                continue
            scores.setdefault(movie_id, []).append((affinity, rating))

    ranked: list[dict[str, float]] = []
    for movie_id, values in scores.items():
        denominator = sum(abs(affinity) for affinity, _ in values)
        if denominator == 0:
            continue

        weighted_rating = sum(affinity * rating for affinity, rating in values) / denominator
        confidence = min(1.0, len(values) / MIN_NEIGHBOR_VOTES)
        ratio = (weighted_rating / 5.0) * 100 * confidence
        ranked.append({"movieId": movie_id, "ratio": ratio})

    return heapq.nlargest(n, ranked, key=lambda item: item["ratio"])


def hybrid_weights(profile: dict[str, Any]) -> tuple[float, float]:
    selected = select_top_preferences([float(value) for value in profile.get("preferences", [])])
    selected_values = [value for value in selected if value > 0]

    content_confidence = 0.0
    if selected_values:
        pref_quantity = min(1.0, len(selected_values) / TOP_PREFS_MIN)
        pref_strength = sum(selected_values) / (len(selected_values) * 100)
        content_confidence = pref_quantity * pref_strength

    positive_neighbors = [
        float(affinity)
        for _, affinity in profile.get("neighbors", [])
        if float(affinity) > 50
    ]
    collaborative_confidence = 0.0
    if positive_neighbors:
        neighbor_quantity = min(1.0, len(positive_neighbors) / NUM_NEIGHBORS)
        neighbor_strength = sum((affinity - 50) / 50 for affinity in positive_neighbors) / len(positive_neighbors)
        collaborative_confidence = neighbor_quantity * neighbor_strength

    total = content_confidence + collaborative_confidence
    if total == 0:
        return 0.5, 0.5
    return content_confidence / total, collaborative_confidence / total


def recommend_hybrid(
    profile: dict[str, Any],
    profiles: dict[str, dict[str, Any]],
    catalog: list[dict[str, Any]],
    available_movie_ids: set[str],
    n: int,
) -> list[dict[str, float]]:
    alpha, beta = hybrid_weights(profile)
    candidate_count = n * 5
    content = recommend_content(profile, catalog, candidate_count)
    collaborative = recommend_collaborative(profile, profiles, available_movie_ids, candidate_count)
    combined: dict[str, dict[str, float]] = {}

    for item in content:
        combined[item["movieId"]] = {"movieId": item["movieId"], "cb": item["ratio"], "cf": 0.0}

    for item in collaborative:
        if item["movieId"] in combined:
            combined[item["movieId"]]["cf"] = item["ratio"]
        else:
            combined[item["movieId"]] = {"movieId": item["movieId"], "cb": 0.0, "cf": item["ratio"]}

    ranked = [
        {"movieId": item["movieId"], "ratio": round(alpha * item["cb"] + beta * item["cf"], 2)}
        for item in combined.values()
    ]
    return heapq.nlargest(n, ranked, key=lambda item: item["ratio"])


def dcg(relevances: list[int]) -> float:
    return sum(rel / math.log2(index + 2) for index, rel in enumerate(relevances))


def evaluate_recommendations(
    recommendations: list[dict[str, float]],
    relevant_movies: set[str],
    test_ratings: dict[str, float],
    k: int,
) -> dict[str, float | list[float]]:
    top_items = recommendations[:k]
    recommended_ids = [item["movieId"] for item in top_items]
    hits = [movie_id for movie_id in recommended_ids if movie_id in relevant_movies]

    precision = len(hits) / k if k else 0.0
    recall = len(hits) / len(relevant_movies) if relevant_movies else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if precision + recall > 0 else 0.0

    binary_relevance = [1 if movie_id in relevant_movies else 0 for movie_id in recommended_ids]
    ideal_relevance = [1] * min(len(relevant_movies), k)
    ndcg = dcg(binary_relevance) / dcg(ideal_relevance) if ideal_relevance else 0.0

    absolute_errors = [
        abs(float(item["ratio"]) / 20.0 - test_ratings[item["movieId"]])
        for item in top_items
        if item["movieId"] in test_ratings
    ]

    return {
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "ndcg": ndcg,
        "absolute_errors": absolute_errors,
    }


def average(values: list[float]) -> float:
    return sum(values) / len(values) if values else 0.0


def run_evaluation(max_users: int | None = None) -> list[dict[str, Any]]:
    catalog = load_catalog()
    available_movie_ids = {str(movie["movieId"]) for movie in catalog}
    profiles = load_profiles()
    relevant_by_user, ratings_by_user = load_test_relevance()

    user_ids = [
        user_id
        for user_id in sorted(relevant_by_user, key=lambda value: int(value))
        if user_id in profiles and relevant_by_user[user_id]
    ]
    if max_users is not None:
        user_ids = user_ids[:max_users]

    techniques = {
        "SRBC": lambda profile: recommend_content(profile, catalog, TOP_K),
        "SRC": lambda profile: recommend_collaborative(profile, profiles, available_movie_ids, TOP_K),
        "HIBRIDO": lambda profile: recommend_hybrid(profile, profiles, catalog, available_movie_ids, TOP_K),
    }

    rows: list[dict[str, Any]] = []
    for technique, recommender in techniques.items():
        precision_values: list[float] = []
        recall_values: list[float] = []
        f1_values: list[float] = []
        ndcg_values: list[float] = []
        absolute_errors: list[float] = []

        for user_id in user_ids:
            profile = profiles[user_id]
            recommendations = recommender(profile)
            metrics = evaluate_recommendations(
                recommendations,
                relevant_by_user[user_id],
                ratings_by_user.get(user_id, {}),
                TOP_K,
            )

            precision_values.append(float(metrics["precision"]))
            recall_values.append(float(metrics["recall"]))
            f1_values.append(float(metrics["f1"]))
            ndcg_values.append(float(metrics["ndcg"]))
            absolute_errors.extend(metrics["absolute_errors"])

        rows.append(
            {
                "technique": technique,
                "users": len(user_ids),
                "precision_at_10": average(precision_values),
                "recall_at_10": average(recall_values),
                "f1_at_10": average(f1_values),
                "ndcg_at_10": average(ndcg_values),
                "mae": average(absolute_errors),
                "mae_pairs": len(absolute_errors),
            }
        )

    return rows


def write_results(rows: list[dict[str, Any]], output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=list(rows[0].keys()), delimiter=";")
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description="Evalúa los recomendadores con el conjunto de test.")
    parser.add_argument("--max-users", type=int, default=None, help="Limita el número de usuarios evaluados.")
    parser.add_argument("--output", type=Path, default=OUTPUT_PATH, help="Ruta del CSV de salida.")
    args = parser.parse_args()

    rows = run_evaluation(max_users=args.max_users)
    write_results(rows, args.output)

    print(f"Resultados guardados en {args.output}")
    for row in rows:
        print(
            f"{row['technique']}: "
            f"P@10={row['precision_at_10']:.4f}, "
            f"R@10={row['recall_at_10']:.4f}, "
            f"F1@10={row['f1_at_10']:.4f}, "
            f"nDCG@10={row['ndcg_at_10']:.4f}, "
            f"MAE={row['mae']:.4f} ({row['mae_pairs']} pares)"
        )


if __name__ == "__main__":
    main()
