"""Node2Vec embedding trainer and artifact loader using the node2vec package and gensim."""

from __future__ import annotations

import pickle
import random
from pathlib import Path
from typing import Any

import networkx as nx
import numpy as np
from node2vec import Node2Vec

from skillbridge.ml import ARTIFACTS_DIR
from skillbridge.ml.graph_builder import build_learning_graph

DEFAULT_NODE2VEC_PARAMS: dict[str, Any] = {
    "dimensions": 64,
    "walk_length": 30,
    "num_walks": 100,
    "p": 1,
    "q": 0.5,
    "window": 10,
    "seed": 42,
    "min_count": 1,
    "workers": 1,
}

NODE2VEC_ARTIFACT_PATH = ARTIFACTS_DIR / "node2vec_embeddings.pkl"


def train_node2vec_embeddings(
    graph: nx.Graph,
    dimensions: int = 64,
    walk_length: int = 30,
    num_walks: int = 100,
    p: float = 1.0,
    q: float = 0.5,
    window: int = 10,
    seed: int = 42,
    workers: int = 1,
) -> dict[str, np.ndarray]:
    """Train Node2Vec embeddings on an undirected NetworkX graph."""
    random.seed(seed)
    np.random.seed(seed)

    n2v = Node2Vec(
        graph,
        dimensions=dimensions,
        walk_length=walk_length,
        num_walks=num_walks,
        p=p,
        q=q,
        workers=workers,
        seed=seed,
        quiet=True,
    )
    model = n2v.fit(
        window=window,
        min_count=1,
        batch_words=4,
        seed=seed,
    )

    embeddings: dict[str, np.ndarray] = {}
    for node_id in sorted(graph.nodes()):
        key = str(node_id)
        if key in model.wv:
            embeddings[node_id] = np.asarray(model.wv[key], dtype=np.float32)
        else:
            embeddings[node_id] = np.zeros(dimensions, dtype=np.float32)
    return embeddings


def save_node2vec_artifact(
    embeddings: dict[str, np.ndarray],
    hyperparameters: dict[str, Any],
    output_path: Path = NODE2VEC_ARTIFACT_PATH,
) -> Path:
    """Persist Node2Vec embeddings and metadata to disk."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    node_ids = sorted(embeddings.keys())
    matrix = np.vstack([embeddings[nid] for nid in node_ids]).astype(np.float32)
    payload = {
        "embeddings": {nid: embeddings[nid] for nid in node_ids},
        "node_ids": node_ids,
        "matrix": matrix,
        "dimensions": int(matrix.shape[1]) if node_ids else int(hyperparameters.get("dimensions", 64)),
        "hyperparameters": hyperparameters,
    }
    with output_path.open("wb") as handle:
        pickle.dump(payload, handle)
    return output_path


def load_node2vec_artifact(artifact_path: Path = NODE2VEC_ARTIFACT_PATH) -> dict[str, Any]:
    """Load saved Node2Vec embeddings artifact."""
    with artifact_path.open("rb") as handle:
        return pickle.load(handle)


def train_and_save_node2vec(
    graph: nx.Graph | None = None,
    output_path: Path = NODE2VEC_ARTIFACT_PATH,
    **kwargs: Any,
) -> dict[str, Any]:
    """Train Node2Vec on the full SkillBridge undirected graph and save to artifacts."""
    params = {**DEFAULT_NODE2VEC_PARAMS, **kwargs}
    if graph is None:
        bundle = build_learning_graph()
        graph = bundle.undirected_graph

    embeddings = train_node2vec_embeddings(
        graph,
        dimensions=int(params["dimensions"]),
        walk_length=int(params["walk_length"]),
        num_walks=int(params["num_walks"]),
        p=float(params["p"]),
        q=float(params["q"]),
        window=int(params["window"]),
        seed=int(params["seed"]),
        workers=int(params.get("workers", 1)),
    )
    save_node2vec_artifact(embeddings, params, output_path=output_path)
    return load_node2vec_artifact(output_path)


if __name__ == "__main__":
    artifact = train_and_save_node2vec()
    print(
        f"Saved Node2Vec embeddings: {len(artifact['node_ids'])} nodes, "
        f"dim={artifact['dimensions']}"
    )
