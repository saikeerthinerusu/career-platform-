"""Link-prediction benchmark comparing Common Neighbours, Node2Vec + LR, and GraphSAGE."""

from __future__ import annotations

import pickle
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

import networkx as nx
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    f1_score,
    roc_auc_score,
    roc_curve,
)

from skillbridge.ml import ARTIFACTS_DIR
from skillbridge.ml.graph_builder import LearningGraphBundle, build_learning_graph
from skillbridge.ml.graphsage_model import (
    DEFAULT_GRAPHSAGE_PARAMS,
    predict_graphsage_scores,
    train_graphsage_link_predictor,
)
from skillbridge.ml.node2vec_model import (
    DEFAULT_NODE2VEC_PARAMS,
    train_node2vec_embeddings,
)

DEFAULT_SEEDS: list[int] = [42, 123, 456, 789, 2026]
METHOD_NAMES: tuple[str, ...] = (
    "Common Neighbours",
    "Node2Vec + Logistic Regression",
    "GraphSAGE",
)
NODE2VEC_LR_ARTIFACT_PATH = ARTIFACTS_DIR / "node2vec_lr.pkl"


@dataclass
class EdgeSplit:
    """Disjoint train / validation / test positive and negative edge split."""

    seed: int
    train_pos: list[tuple[str, str]]
    val_pos: list[tuple[str, str]]
    test_pos: list[tuple[str, str]]
    train_neg: list[tuple[str, str]]
    val_neg: list[tuple[str, str]]
    test_neg: list[tuple[str, str]]
    train_graph: nx.Graph


def _canonical_edge(u: str, v: str) -> tuple[str, str]:
    return (u, v) if u < v else (v, u)


def sample_negative_edges(
    node_ids: list[str],
    forbidden_edges: set[tuple[str, str]],
    count: int,
    seed: int,
) -> list[tuple[str, str]]:
    """Sample `count` distinct undirected non-edges not in `forbidden_edges`."""
    rng = np.random.default_rng(seed)
    n = len(node_ids)
    max_possible = n * (n - 1) // 2 - len(forbidden_edges)
    if count > max_possible:
        raise ValueError(f"Requested {count} negative edges, but only {max_possible} are available")

    negatives: list[tuple[str, str]] = []
    seen = set(forbidden_edges)
    while len(negatives) < count:
        batch = max(count - len(negatives), 256) * 2
        i_idx = rng.integers(0, n, size=batch)
        j_idx = rng.integers(0, n, size=batch)
        for i, j in zip(i_idx.tolist(), j_idx.tolist()):
            if i == j:
                continue
            u, v = node_ids[i], node_ids[j]
            edge = _canonical_edge(u, v)
            if edge in seen:
                continue
            seen.add(edge)
            negatives.append(edge)
            if len(negatives) == count:
                break
    return negatives


def split_edges(
    graph: nx.Graph,
    seed: int = 42,
    train_ratio: float = 0.8,
    val_ratio: float = 0.1,
) -> EdgeSplit:
    """Split undirected edges 80/10/10 with equal numbers of disjoint random negative edges."""
    if not (0.0 < train_ratio < 1.0 and 0.0 <= val_ratio < 1.0 and train_ratio + val_ratio < 1.0):
        raise ValueError("Invalid split ratios")

    all_edges = sorted({_canonical_edge(u, v) for u, v in graph.edges() if u != v})
    rng = np.random.default_rng(seed)
    perm = rng.permutation(len(all_edges))
    shuffled = [all_edges[i] for i in perm.tolist()]

    n_total = len(shuffled)
    n_val = int(round(val_ratio * n_total))
    n_test = int(round((1.0 - train_ratio - val_ratio) * n_total))
    n_train = n_total - n_val - n_test

    train_pos = shuffled[:n_train]
    val_pos = shuffled[n_train : n_train + n_val]
    test_pos = shuffled[n_train + n_val :]

    all_pos_set = set(all_edges)
    neg_edges = sample_negative_edges(
        sorted(graph.nodes()),
        forbidden_edges=all_pos_set,
        count=n_total,
        seed=seed + 10_000,
    )
    train_neg = neg_edges[:n_train]
    val_neg = neg_edges[n_train : n_train + n_val]
    test_neg = neg_edges[n_train + n_val :]

    train_graph = nx.Graph()
    for node_id, attrs in graph.nodes(data=True):
        train_graph.add_node(node_id, **attrs)
    for u, v in train_pos:
        attrs = dict(graph[u][v]) if graph.has_edge(u, v) else {}
        train_graph.add_edge(u, v, **attrs)

    return EdgeSplit(
        seed=seed,
        train_pos=train_pos,
        val_pos=val_pos,
        test_pos=test_pos,
        train_neg=train_neg,
        val_neg=val_neg,
        test_neg=test_neg,
        train_graph=train_graph,
    )


def hadamard_features(
    embeddings: dict[str, np.ndarray],
    edges: list[tuple[str, str]],
) -> np.ndarray:
    """Compute element-wise (Hadamard) product of node embedding pairs."""
    if not edges:
        dim = len(next(iter(embeddings.values())))
        return np.empty((0, dim), dtype=np.float32)
    return np.vstack([embeddings[u] * embeddings[v] for u, v in edges]).astype(np.float32)


def _common_neighbours_scores(train_graph: nx.Graph, pairs: list[tuple[str, str]]) -> np.ndarray:
    scores = [
        float(sum(1 for _ in nx.common_neighbors(train_graph, u, v)))
        for u, v in pairs
    ]
    return np.asarray(scores, dtype=np.float32)


def _compute_binary_metrics(
    y_true: np.ndarray,
    y_score: np.ndarray,
    y_pred: np.ndarray,
) -> dict[str, Any]:
    fpr, tpr, _ = roc_curve(y_true, y_score)
    return {
        "auc_roc": float(roc_auc_score(y_true, y_score)),
        "average_precision": float(average_precision_score(y_true, y_score)),
        "f1": float(f1_score(y_true, y_pred, zero_division=0)),
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "fpr": fpr.tolist(),
        "tpr": tpr.tolist(),
    }


def _evaluate_skill_career_ranking(
    graph: nx.Graph,
    split: EdgeSplit,
    score_pairs_fn: Callable[[list[tuple[str, str]]], np.ndarray],
    seed: int,
    k: int = 10,
) -> dict[str, float]:
    """
    Compute filtered Hits@10 and Precision@10 for held-out skill-to-career_role test edges.

    For each career_role with at least one held-out skill edge in test_pos:
    - Candidate skills exclude skills already linked to that career_role in train_pos or val_pos.
    - Precision@10 = fraction of top-10 ranked candidates that are true test skills for that role.
    - Hits@10 = fraction of held-out (skill, career_role) test edges ranked in the top-10
      when evaluated in the filtered setting (other held-out true test skills excluded).
    """
    rng = np.random.default_rng(seed + 50_000)
    all_skills = sorted(
        nid for nid, attrs in graph.nodes(data=True) if attrs.get("type") == "skill"
    )

    known_by_role: dict[str, set[str]] = defaultdict(set)
    for u, v in split.train_pos + split.val_pos:
        tu = graph.nodes[u].get("type")
        tv = graph.nodes[v].get("type")
        if tu == "career_role" and tv == "skill":
            known_by_role[u].add(v)
        elif tv == "career_role" and tu == "skill":
            known_by_role[v].add(u)

    test_by_role: dict[str, set[str]] = defaultdict(set)
    for u, v in split.test_pos:
        tu = graph.nodes[u].get("type")
        tv = graph.nodes[v].get("type")
        if tu == "career_role" and tv == "skill":
            test_by_role[u].add(v)
        elif tv == "career_role" and tu == "skill":
            test_by_role[v].add(u)

    if not test_by_role:
        return {"hits_at_10": 0.0, "precision_at_10": 0.0}

    precisions: list[float] = []
    hits: list[float] = []

    for role_id in sorted(test_by_role.keys()):
        true_skills = test_by_role[role_id]
        known_skills = known_by_role[role_id]
        candidates = [s for s in all_skills if s not in known_skills]
        if not candidates:
            continue

        # Randomize candidate order before stable descending sort so tied scores do not bias alphabetically.
        perm = rng.permutation(len(candidates))
        shuffled_candidates = [candidates[i] for i in perm.tolist()]
        pairs = [(role_id, s) for s in shuffled_candidates]
        scores = score_pairs_fn(pairs)

        order = np.argsort(-scores, kind="mergesort")
        ranked_skills = [shuffled_candidates[i] for i in order.tolist()]

        top_k = ranked_skills[:k]
        precisions.append(len(set(top_k) & true_skills) / float(k))

        for target_skill in sorted(true_skills):
            others = true_skills - {target_skill}
            filtered_rank = 1
            found = False
            for cand in ranked_skills:
                if cand == target_skill:
                    found = True
                    break
                if cand in others:
                    continue
                filtered_rank += 1
            hits.append(1.0 if (found and filtered_rank <= k) else 0.0)

    return {
        "hits_at_10": float(np.mean(hits)) if hits else 0.0,
        "precision_at_10": float(np.mean(precisions)) if precisions else 0.0,
    }


def evaluate_seed(bundle: LearningGraphBundle, seed: int) -> dict[str, dict[str, Any]]:
    """Evaluate Common Neighbours, Node2Vec + LR, and GraphSAGE on a single split seed."""
    graph = bundle.undirected_graph
    split = split_edges(graph, seed=seed, train_ratio=0.8, val_ratio=0.1)

    test_pairs = split.test_pos + split.test_neg
    y_test = np.array([1] * len(split.test_pos) + [0] * len(split.test_neg), dtype=np.int64)

    train_pairs = split.train_pos + split.train_neg
    y_train = np.array([1] * len(split.train_pos) + [0] * len(split.train_neg), dtype=np.int64)

    results: dict[str, dict[str, Any]] = {}

    # 1. Common Neighbours baseline (computed strictly on train_graph)
    cn_test_scores = _common_neighbours_scores(split.train_graph, test_pairs)
    cn_test_pred = (cn_test_scores >= 1.0).astype(np.int64)
    cn_metrics = _compute_binary_metrics(y_test, cn_test_scores, cn_test_pred)
    cn_ranking = _evaluate_skill_career_ranking(
        graph,
        split,
        lambda pairs: _common_neighbours_scores(split.train_graph, pairs),
        seed=seed,
    )
    results["Common Neighbours"] = {**cn_metrics, **cn_ranking}

    # 2. Node2Vec + Logistic Regression (trained strictly on train_graph & train_pairs)
    n2v_embeddings = train_node2vec_embeddings(
        split.train_graph,
        dimensions=int(DEFAULT_NODE2VEC_PARAMS["dimensions"]),
        walk_length=int(DEFAULT_NODE2VEC_PARAMS["walk_length"]),
        num_walks=int(DEFAULT_NODE2VEC_PARAMS["num_walks"]),
        p=float(DEFAULT_NODE2VEC_PARAMS["p"]),
        q=float(DEFAULT_NODE2VEC_PARAMS["q"]),
        window=int(DEFAULT_NODE2VEC_PARAMS["window"]),
        seed=seed,
        workers=1,
    )
    X_train_n2v = hadamard_features(n2v_embeddings, train_pairs)
    X_test_n2v = hadamard_features(n2v_embeddings, test_pairs)

    clf = LogisticRegression(max_iter=1000, random_state=seed)
    clf.fit(X_train_n2v, y_train)
    n2v_test_scores = clf.predict_proba(X_test_n2v)[:, 1].astype(np.float32)
    n2v_test_pred = clf.predict(X_test_n2v).astype(np.int64)
    n2v_metrics = _compute_binary_metrics(y_test, n2v_test_scores, n2v_test_pred)
    n2v_ranking = _evaluate_skill_career_ranking(
        graph,
        split,
        lambda pairs: clf.predict_proba(hadamard_features(n2v_embeddings, pairs))[:, 1].astype(np.float32),
        seed=seed,
    )
    results["Node2Vec + Logistic Regression"] = {**n2v_metrics, **n2v_ranking}

    # 3. GraphSAGE (trained strictly on train_pos with negative sampling)
    train_pos_idx = np.array(
        [[bundle.node_to_idx[u], bundle.node_to_idx[v]] for u, v in split.train_pos],
        dtype=np.int64,
    )
    _, sage_embeddings, _, _, _ = train_graphsage_link_predictor(
        features=bundle.features,
        train_pos_edges_idx=train_pos_idx,
        hidden_channels=int(DEFAULT_GRAPHSAGE_PARAMS["hidden_channels"]),
        out_channels=int(DEFAULT_GRAPHSAGE_PARAMS["out_channels"]),
        aggr=str(DEFAULT_GRAPHSAGE_PARAMS["aggr"]),
        dropout=float(DEFAULT_GRAPHSAGE_PARAMS["dropout"]),
        lr=float(DEFAULT_GRAPHSAGE_PARAMS["lr"]),
        epochs=int(DEFAULT_GRAPHSAGE_PARAMS["epochs"]),
        seed=seed,
    )
    test_pairs_idx = np.array(
        [[bundle.node_to_idx[u], bundle.node_to_idx[v]] for u, v in test_pairs],
        dtype=np.int64,
    )
    sage_test_scores = predict_graphsage_scores(sage_embeddings, test_pairs_idx)
    sage_test_pred = (sage_test_scores >= 0.5).astype(np.int64)
    sage_metrics = _compute_binary_metrics(y_test, sage_test_scores, sage_test_pred)

    def _score_sage_pairs(pairs: list[tuple[str, str]]) -> np.ndarray:
        idx = np.array([[bundle.node_to_idx[u], bundle.node_to_idx[v]] for u, v in pairs], dtype=np.int64)
        return predict_graphsage_scores(sage_embeddings, idx)

    sage_ranking = _evaluate_skill_career_ranking(
        graph,
        split,
        _score_sage_pairs,
        seed=seed,
    )
    results["GraphSAGE"] = {**sage_metrics, **sage_ranking}

    return results


def run_benchmark(
    seeds: list[int] | None = None,
    bundle: LearningGraphBundle | None = None,
) -> dict[str, Any]:
    """Run all three link-prediction methods across 5 seeds and aggregate mean +/- std."""
    if bundle is None:
        bundle = build_learning_graph()
    seed_list = list(seeds or DEFAULT_SEEDS)

    per_seed_raw: dict[str, list[dict[str, Any]]] = {name: [] for name in METHOD_NAMES}
    roc_curves: dict[str, list[dict[str, Any]]] = {name: [] for name in METHOD_NAMES}

    for seed in seed_list:
        seed_res = evaluate_seed(bundle, seed)
        for method in METHOD_NAMES:
            metrics = seed_res[method]
            roc_curves[method].append(
                {
                    "seed": seed,
                    "fpr": metrics["fpr"],
                    "tpr": metrics["tpr"],
                    "auc_roc": metrics["auc_roc"],
                }
            )
            per_seed_raw[method].append(
                {
                    "seed": seed,
                    "auc_roc": metrics["auc_roc"],
                    "average_precision": metrics["average_precision"],
                    "f1": metrics["f1"],
                    "accuracy": metrics["accuracy"],
                    "hits_at_10": metrics["hits_at_10"],
                    "precision_at_10": metrics["precision_at_10"],
                }
            )

    metric_keys = (
        "auc_roc",
        "average_precision",
        "f1",
        "accuracy",
        "hits_at_10",
        "precision_at_10",
    )

    methods_summary: dict[str, Any] = {}
    for method in METHOD_NAMES:
        summary: dict[str, dict[str, float]] = {}
        for key in metric_keys:
            vals = np.array([row[key] for row in per_seed_raw[method]], dtype=np.float64)
            summary[key] = {
                "mean": float(np.mean(vals)),
                "std": float(np.std(vals, ddof=1)) if len(vals) > 1 else 0.0,
            }
        methods_summary[method] = {
            "per_seed": per_seed_raw[method],
            "summary": summary,
        }

    best_method = max(
        METHOD_NAMES,
        key=lambda m: (
            methods_summary[m]["summary"]["auc_roc"]["mean"],
            methods_summary[m]["summary"]["average_precision"]["mean"],
        ),
    )

    sample_split = split_edges(bundle.undirected_graph, seed=seed_list[0], train_ratio=0.8, val_ratio=0.1)

    return {
        "graph_summary": bundle.summary,
        "feature_shape": list(bundle.features.shape),
        "seeds": seed_list,
        "split": {
            "train_ratio": 0.8,
            "val_ratio": 0.1,
            "test_ratio": 0.1,
            "train_pos_edges": len(sample_split.train_pos),
            "val_pos_edges": len(sample_split.val_pos),
            "test_pos_edges": len(sample_split.test_pos),
            "negative_sampling_ratio": 1.0,
        },
        "hyperparameters": {
            "node2vec": DEFAULT_NODE2VEC_PARAMS,
            "logistic_regression": {"max_iter": 1000, "edge_operator": "hadamard"},
            "graphsage": DEFAULT_GRAPHSAGE_PARAMS,
            "common_neighbours": {"threshold": ">= 1 common neighbour"},
        },
        "ranking_definition": (
            "Skill-to-career_role links in test split: filtered Hits@10 over held-out "
            "edges and Precision@10 averaged across career roles with held-out skill links."
        ),
        "best_method": best_method,
        "methods": methods_summary,
        "roc_curves": roc_curves,
    }


def train_and_save_node2vec_lr_classifier(
    embeddings: dict[str, np.ndarray],
    graph: nx.Graph,
    seed: int = 42,
    output_path: Path = NODE2VEC_LR_ARTIFACT_PATH,
) -> Path:
    """Train a Logistic Regression link classifier on full-graph Node2Vec Hadamard features."""
    pos_edges = sorted({_canonical_edge(u, v) for u, v in graph.edges() if u != v})
    neg_edges = sample_negative_edges(
        sorted(graph.nodes()),
        forbidden_edges=set(pos_edges),
        count=len(pos_edges),
        seed=seed + 20_000,
    )
    pairs = pos_edges + neg_edges
    y = np.array([1] * len(pos_edges) + [0] * len(neg_edges), dtype=np.int64)
    X = hadamard_features(embeddings, pairs)
    clf = LogisticRegression(max_iter=1000, random_state=seed)
    clf.fit(X, y)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("wb") as handle:
        pickle.dump({"classifier": clf, "seed": seed}, handle)
    return output_path
