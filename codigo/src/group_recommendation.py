from src.content_based import recommend_content_based
from src.collaborative import recommend_collaborative
from src.hybrid import recommend_hybrid

import pandas as pd


MAX_GROUP_SIZE = 5


def borda_count_aggregate(individual_results: dict[int, list[dict]],
                          n: int,
                          group_history: set[str]) -> list[dict]:
    scores: dict[int, dict] = {}

    for uid, results in individual_results.items():
        if not results:
            continue

        min_ratio = min(item["ratio"] for item in results)

        for item in results:
            mid = item["movieId"]
            if str(mid) in group_history:
                continue
            adjusted_score = item["ratio"] - min_ratio

            if mid in scores:
                scores[mid]["points"] += adjusted_score
                scores[mid]["user_ratios"][uid] = item["ratio"]
            else:
                scores[mid] = {
                    "points": adjusted_score,
                    "data": item.copy(),
                    "user_ratios": {uid: item["ratio"]}
                }

    if not scores:
        return []

    n_users = len(individual_results)
    ranked = sorted(scores.values(), key=lambda s: s["points"], reverse=True)

    results: list[dict] = []
    for entry in ranked[:n]:
        item = entry["data"].copy()
        user_ratios = entry["user_ratios"]
        avg_ratio = sum(user_ratios.values()) / len(user_ratios)
        coverage = len(user_ratios) / n_users
        item["ratio"] = round(avg_ratio * coverage, 2)
        item["borda_points"] = entry["points"]
        item["user_ratios"] = user_ratios.copy()
        results.append(item)

    return sorted(results, key=lambda x: x["ratio"], reverse=True)


def recommend_group(user_profiles: list[dict],
                    all_profiles: dict,
                    catalog: pd.DataFrame,
                    technique: str,
                    n: int = 10,
                    n_individual: int | None = None) -> list[dict]:
    if n_individual is None:
        n_individual = n * 5

    individual_results: dict[int, list[dict]] = {}

    for profile in user_profiles:
        if technique == "SRBC":
            recs = recommend_content_based(profile, catalog, n=n_individual)
        elif technique == "SRC":
            if not profile.get("neighbors"):
                recs = []
            else:
                recs = recommend_collaborative(
                    profile, all_profiles, catalog, n=n_individual,
                )
        elif technique == "HIBRIDO":
            recs = recommend_hybrid(profile, all_profiles, catalog, n=n_individual)
        else:
            recs = []
        individual_results[profile["id"]] = recs

    group_history: set[str] = set()
    for profile in user_profiles:
        group_history.update(profile.get("history", {}).keys())

    return borda_count_aggregate(individual_results, n, group_history)
