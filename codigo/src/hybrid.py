from __future__ import annotations

import pandas as pd

from src.collaborative import NUM_NEIGHBORS, recommend_collaborative
from src.content_based import TOP_PREFS_MIN, recommend_content_based, select_top_preferences


def compute_hybrid_weights(user_profile: dict) -> tuple[float, float]:
    selected = select_top_preferences(user_profile.get("preferences", []))
    selected_values = [v for v in selected if v > 0]

    if selected_values:
        pref_quantity = min(1.0, len(selected_values) / TOP_PREFS_MIN)
        pref_strength = sum(selected_values) / (len(selected_values) * 100)
        content_confidence = pref_quantity * pref_strength
    else:
        content_confidence = 0.0

    positive_neighbors = [
        affinity
        for _, affinity in user_profile.get("neighbors", [])
        if affinity > 50
    ]
    if positive_neighbors:
        neighbor_quantity = min(1.0, len(positive_neighbors) / NUM_NEIGHBORS)
        neighbor_strength = sum((a - 50) / 50 for a in positive_neighbors) / len(positive_neighbors)
        collaborative_confidence = neighbor_quantity * neighbor_strength
    else:
        collaborative_confidence = 0.0

    total = content_confidence + collaborative_confidence
    if total == 0:
        return 0.5, 0.5

    alpha = content_confidence / total
    beta = collaborative_confidence / total
    return round(alpha, 4), round(beta, 4)


def recommend_hybrid(user_profile: dict, all_profiles: dict,
                     catalog: pd.DataFrame, n: int = 10) -> list[dict]:
    alpha, beta = compute_hybrid_weights(user_profile)

    internal_n = n * 5

    results_cb = recommend_content_based(user_profile, catalog, n=internal_n)
    results_cf = []
    if user_profile.get("neighbors"):
        results_cf = recommend_collaborative(user_profile, all_profiles, catalog, n=internal_n)

    combined: dict[int, dict] = {}
    for r in results_cb:
        mid = r["movieId"]
        combined[mid] = r.copy()
        combined[mid]["ratio_cb"] = r["ratio"]
        combined[mid]["ratio_cf"] = 0.0

    for r in results_cf:
        mid = r["movieId"]
        if mid in combined:
            combined[mid]["ratio_cf"] = r["ratio"]
        else:
            combined[mid] = r.copy()
            combined[mid]["ratio_cb"] = 0.0
            combined[mid]["ratio_cf"] = r["ratio"]

    for item in combined.values():
        cb = item.get("ratio_cb", 0.0)
        cf = item.get("ratio_cf", 0.0)
        item["alpha"] = alpha
        item["beta"] = beta
        item["ratio"] = round(alpha * cb + beta * cf, 2)

    return sorted(combined.values(), key=lambda x: x["ratio"], reverse=True)[:n]
