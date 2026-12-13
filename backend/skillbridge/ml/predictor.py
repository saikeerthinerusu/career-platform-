"""Inference module for link prediction and Node2Vec skill similarity."""

from __future__ import annotations

import json
import pickle
from functools import lru_cache
from typing import Any

import networkx as nx
import numpy as np
import torch

from skillbridge.ml.evaluate import RESULTS_JSON_PATH
from skillbridge.ml.graph_builder import LearningGraphBundle, build_learning_graph, resolve_node_id
from skillbridge.ml.graphsage_model import GRAPHSAGE_ARTIFACT_PATH, load_graphsage_artifact
from skillbridge.ml.link_prediction import NODE2VEC_LR_ARTIFACT_PATH
from skillbridge.ml.node2vec_model import NODE2VEC_ARTIFACT_PATH


@lru_cache(maxsize=1)
def _get_bundle() -> LearningGraphBundle:
    return build_learning_graph()


@lru_cache(maxsize=1)
def _get_node2vec_artifact() -> dict[str, Any]:
    if not NODE2VEC_ARTIFACT_PATH.is_file():
        raise FileNotFoundError(
            f"Node2Vec artifact not found at {NODE2VEC_ARTIFACT_PATH}. "
            "Run `python -m skillbridge.ml.run_all` first."
        )
    with NODE2VEC_ARTIFACT_PATH.open("rb") as handle:
        return pickle.load(handle)


@lru_cache(maxsize=1)
def _get_node2vec_lr_artifact() -> dict[str, Any]:
    if not NODE2VEC_LR_ARTIFACT_PATH.is_file():
        raise FileNotFoundError(
            f"Node2Vec LR classifier artifact not found at {NODE2VEC_LR_ARTIFACT_PATH}. "
            "Run `python -m skillbridge.ml.run_all` first."
        )
    with NODE2VEC_LR_ARTIFACT_PATH.open("rb") as handle:
        return pickle.load(handle)


@lru_cache(maxsize=1)
def _get_graphsage_artifact() -> dict[str, Any]:
    if not GRAPHSAGE_ARTIFACT_PATH.is_file():
        raise FileNotFoundError(
            f"GraphSAGE checkpoint not found at {GRAPHSAGE_ARTIFACT_PATH}. "
            "Run `python -m skillbridge.ml.run_all` first."
        )
    return load_graphsage_artifact(GRAPHSAGE_ARTIFACT_PATH)


def clear_predictor_cache() -> None:
    """Clear cached graph and model artifacts (useful after retraining)."""
    _get_bundle.cache_clear()
    _get_node2vec_artifact.cache_clear()
    _get_node2vec_lr_artifact.cache_clear()
    _get_graphsage_artifact.cache_clear()


def get_best_model_name() -> str:
    """Determine the winning model from evaluation results JSON."""
    if RESULTS_JSON_PATH.is_file():
        data = json.loads(RESULTS_JSON_PATH.read_text(encoding="utf-8"))
        best = data.get("best_method")
        if best:
            return str(best)
    return "GraphSAGE"


def load_evaluation_results() -> dict[str, Any]:
    """Load the saved evaluation results JSON."""
    if not RESULTS_JSON_PATH.is_file():
        raise FileNotFoundError(
            f"Evaluation results not found at {RESULTS_JSON_PATH}. "
            "Run `python -m skillbridge.ml.run_all` first."
        )
    return json.loads(RESULTS_JSON_PATH.read_text(encoding="utf-8"))


def predict_links(
    node_id: str,
    top_k: int = 10,
    target_type: str | None = None,
) -> list[dict[str, Any]]:
    """
    Return the top-k predicted new links for `node_id` using the best evaluated model.

    `node_id` may be a graph node ID (e.g., 'career-ai-engineer') or a node name ('AI Engineer').
    """
    if top_k < 1:
        return []

    bundle = _get_bundle()
    graph = bundle.undirected_graph
    resolved_id = resolve_node_id(graph, node_id)
    if resolved_id is None:
        raise KeyError(f"Unknown graph node: {node_id!r}")

    existing_neighbors = set(graph.neighbors(resolved_id)) | {resolved_id}
    candidates = [
        cand_id
        for cand_id in bundle.node_ids
        if cand_id not in existing_neighbors
        and (target_type is None or graph.nodes[cand_id].get("type") == target_type)
    ]
    if not candidates:
        return []

    best_model = get_best_model_name()
    scores: np.ndarray

    if best_model == "GraphSAGE":
        ckpt = _get_graphsage_artifact()
        embeddings = torch.tensor(ckpt["node_embeddings"], dtype=torch.float32)
        node_to_idx = ckpt["node_to_idx"]
        src_idx = node_to_idx[resolved_id]
        src_vec = embeddings[src_idx]
        cand_indices = torch.tensor([node_to_idx[c] for c in candidates], dtype=torch.long)
        logits = (embeddings[cand_indices] * src_vec).sum(dim=-1)
        scores = torch.sigmoid(logits).numpy()
    elif best_model == "Node2Vec + Logistic Regression":
        n2v = _get_node2vec_artifact()["embeddings"]
        clf = _get_node2vec_lr_artifact()["classifier"]
        src_vec = n2v[resolved_id]
        features = np.vstack([src_vec * n2v[c] for c in candidates]).astype(np.float32)
        scores = clf.predict_proba(features)[:, 1]
    else:
        scores = np.array(
            [float(sum(1 for _ in nx.common_neighbors(graph, resolved_id, c))) for c in candidates],
            dtype=np.float32,
        )

    order = np.argsort(-scores, kind="mergesort")[:top_k]
    predictions: list[dict[str, Any]] = []
    for idx in order.tolist():
        cand_id = candidates[idx]
        attrs = graph.nodes[cand_id]
        predictions.append(
            {
                "node_id": cand_id,
                "name": attrs.get("name", cand_id),
                "type": attrs.get("type", "unknown"),
                "category": attrs.get("category", ""),
                "score": round(float(scores[idx]), 6),
                "model": best_model,
            }
        )
    return predictions


def find_similar_skills(skill: str, top_k: int = 10) -> list[dict[str, Any]]:
    """Return top-k nearest skills by cosine similarity of Node2Vec embeddings."""
    if top_k < 1:
        return []

    bundle = _get_bundle()
    graph = bundle.undirected_graph
    resolved_id = resolve_node_id(graph, skill, node_type="skill")
    if resolved_id is None:
        raise KeyError(f"Unknown skill node: {skill!r}")

    n2v = _get_node2vec_artifact()["embeddings"]
    query_vec = n2v[resolved_id]
    query_norm = float(np.linalg.norm(query_vec))
    if query_norm == 0.0:
        return []

    skill_ids = [
        nid
        for nid in bundle.node_ids
        if nid != resolved_id and graph.nodes[nid].get("type") == "skill"
    ]
    if not skill_ids:
        return []

    mat = np.vstack([n2v[sid] for sid in skill_ids]).astype(np.float32)
    norms = np.linalg.norm(mat, axis=1)
    denom = np.where(norms > 0.0, norms * query_norm, 1.0)
    sims = (mat @ query_vec) / denom
    sims = np.where(norms > 0.0, sims, 0.0)

    order = np.argsort(-sims, kind="mergesort")[:top_k]
    results: list[dict[str, Any]] = []
    for idx in order.tolist():
        sid = skill_ids[idx]
        attrs = graph.nodes[sid]
        results.append(
            {
                "skill_id": sid,
                "skill_name": attrs.get("name", sid),
                "category": attrs.get("category", ""),
                "similarity": round(float(sims[idx]), 6),
            }
        )
    return results


def suggest_related_skills_for_missing(
    missing_skills: list[str],
    known_skills: set[str] | list[str] | None = None,
    target_role: str | None = None,
    top_k: int = 8,
) -> list[dict[str, Any]]:
    """
    Suggest related skills worth learning next to missing skills using graph-learning models.

    Combines Node2Vec cosine similarity from missing skills and predicted skill links
    for `target_role`, excluding skills already known or already in `missing_skills`.
    """
    if top_k < 1:
        return []

    known_norm = {str(s).strip().casefold() for s in (known_skills or []) if str(s).strip()}
    missing_norm = {str(s).strip().casefold() for s in missing_skills if str(s).strip()}
    excluded = known_norm | missing_norm

    candidates: dict[str, dict[str, Any]] = {}

    if target_role:
        try:
            predicted = predict_links(target_role, top_k=max(10, top_k * 2), target_type="skill")
            for item in predicted:
                name_key = str(item["name"]).strip().casefold()
                if name_key in excluded:
                    continue
                candidates[item["node_id"]] = {
                    "skill_id": item["node_id"],
                    "skill_name": item["name"],
                    "category": item.get("category", ""),
                    "score": float(item["score"]),
                    "source": item["model"],
                    "reason": f"Predicted high-affinity skill for {target_role} ({item['model']})",
                }
        except (KeyError, FileNotFoundError):
            pass

    for missing in missing_skills[:5]:
        try:
            similar = find_similar_skills(missing, top_k=5)
            for item in similar:
                name_key = str(item["skill_name"]).strip().casefold()
                if name_key in excluded:
                    continue
                sid = item["skill_id"]
                score = float(item["similarity"])
                existing = candidates.get(sid)
                if existing is None or score > existing["score"]:
                    candidates[sid] = {
                        "skill_id": sid,
                        "skill_name": item["skill_name"],
                        "category": item.get("category", ""),
                        "score": score,
                        "source": "Node2Vec",
                        "reason": f"Related to missing skill '{missing}' (cosine similarity {score:.2f})",
                    }
        except (KeyError, FileNotFoundError):
            continue

    ranked = sorted(candidates.values(), key=lambda x: (-x["score"], x["skill_name"].casefold()))
    return ranked[:top_k]

