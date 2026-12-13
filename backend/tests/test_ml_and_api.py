"""Pytest suite for SkillBridge graph learning, split integrity, and JWT-protected ML endpoints."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("CAREER_JWT_SECRET", "pytest-skillbridge-ml-secret-key-32bytes")

from database import Base, get_db  # noqa: E402
from main import app  # noqa: E402
from skillbridge.ml.graph_builder import build_learning_graph  # noqa: E402
from skillbridge.ml.graphsage_model import GRAPHSAGE_ARTIFACT_PATH, load_graphsage_artifact  # noqa: E402
from skillbridge.ml.link_prediction import split_edges  # noqa: E402
from skillbridge.ml.node2vec_model import NODE2VEC_ARTIFACT_PATH, load_node2vec_artifact  # noqa: E402
from skillbridge.ml.predictor import find_similar_skills, predict_links  # noqa: E402


def test_graph_loading():
    bundle = build_learning_graph()
    summary = bundle.summary

    assert summary["undirected_node_count"] > 0
    assert summary["undirected_edge_count"] > 0

    for expected_type in ("student", "skill", "career_role", "course", "project", "opportunity"):
        assert expected_type in summary["nodes_by_type"]
        assert summary["nodes_by_type"][expected_type] > 0

    for expected_rel in ("has_skill", "requires", "prerequisite_of", "teaches", "uses_skill", "targets_role"):
        assert expected_rel in summary["directed_edges_by_type"]
        assert summary["directed_edges_by_type"][expected_rel] > 0

    assert bundle.features.shape[0] == summary["undirected_node_count"]
    assert bundle.features.shape[1] > len(summary["nodes_by_type"])


def test_embedding_shape():
    bundle = build_learning_graph()
    n_nodes = bundle.summary["undirected_node_count"]

    assert NODE2VEC_ARTIFACT_PATH.is_file(), "Run `python -m skillbridge.ml.run_all` first"
    n2v = load_node2vec_artifact()
    assert n2v["matrix"].shape == (n_nodes, 64)
    assert len(n2v["embeddings"]) == n_nodes

    assert GRAPHSAGE_ARTIFACT_PATH.is_file(), "Run `python -m skillbridge.ml.run_all` first"
    sage = load_graphsage_artifact()
    assert tuple(sage["node_embeddings"].shape) == (n_nodes, 32)


def test_split_no_leakage():
    bundle = build_learning_graph()
    graph = bundle.undirected_graph
    split = split_edges(graph, seed=42, train_ratio=0.8, val_ratio=0.1)

    train_set = set(split.train_pos)
    val_set = set(split.val_pos)
    test_set = set(split.test_pos)
    all_pos = train_set | val_set | test_set

    assert len(train_set) == len(split.train_pos)
    assert len(val_set) == len(split.val_pos)
    assert len(test_set) == len(split.test_pos)

    assert train_set.isdisjoint(val_set)
    assert train_set.isdisjoint(test_set)
    assert val_set.isdisjoint(test_set)

    # Verify train_graph contains only train_pos edges and zero val/test edges
    train_graph_edges = {tuple(sorted((u, v))) for u, v in split.train_graph.edges()}
    assert train_graph_edges == train_set
    assert train_graph_edges.isdisjoint(val_set)
    assert train_graph_edges.isdisjoint(test_set)

    # Verify negative edges match counts and never overlap with any true edge
    assert len(split.train_neg) == len(split.train_pos)
    assert len(split.val_neg) == len(split.val_pos)
    assert len(split.test_neg) == len(split.test_pos)

    all_neg = set(split.train_neg) | set(split.val_neg) | set(split.test_neg)
    assert len(all_neg) == len(split.train_neg) + len(split.val_neg) + len(split.test_neg)
    assert all_neg.isdisjoint(all_pos)


def test_predictor_and_similar_skills():
    bundle = build_learning_graph()
    graph = bundle.undirected_graph

    preds = predict_links("career-ai-engineer", top_k=5)
    assert len(preds) == 5
    existing_neighbors = set(graph.neighbors("career-ai-engineer"))
    for item in preds:
        assert item["node_id"] not in existing_neighbors
        assert item["node_id"] != "career-ai-engineer"
        assert isinstance(item["score"], float)

    similar = find_similar_skills("Python", top_k=5)
    assert len(similar) == 5
    for item in similar:
        assert item["skill_id"] != "skill-python"
        assert -1.0001 <= item["similarity"] <= 1.0001


@pytest.fixture()
def auth_client(tmp_path):
    db_file = tmp_path / "test_ml_api.db"
    test_engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as client:
            reg = client.post(
                "/auth/register",
                json={
                    "username": "mltester",
                    "email": "mltester@example.com",
                    "password": "StrongPassword123",
                },
            )
            assert reg.status_code == 201
            login = client.post(
                "/auth/login",
                data={"username": "mltester", "password": "StrongPassword123"},
            )
            assert login.status_code == 200
            token = login.json()["access_token"]
            yield client, {"Authorization": f"Bearer {token}"}
    finally:
        app.dependency_overrides.clear()


def test_ml_endpoints_return_200(auth_client):
    client, headers = auth_client

    # Verify JWT protection
    assert client.get("/api/skillbridge/ml/evaluation").status_code == 401
    assert client.get("/api/skillbridge/ml/predict-links?node_id=career-ai-engineer").status_code == 401
    assert client.get("/api/skillbridge/ml/similar-skills?skill=Python").status_code == 401

    graph_res = client.get("/api/skillbridge/graph")
    assert graph_res.status_code == 200

    eval_res = client.get("/api/skillbridge/ml/evaluation", headers=headers)
    assert eval_res.status_code == 200
    eval_data = eval_res.json()
    for method in ("Common Neighbours", "Node2Vec + Logistic Regression", "GraphSAGE"):
        assert method in eval_data["methods"]

    pred_res = client.get(
        "/api/skillbridge/ml/predict-links",
        params={"node_id": "career-ai-engineer", "top_k": 5},
        headers=headers,
    )
    assert pred_res.status_code == 200
    assert len(pred_res.json()["predictions"]) == 5

    sim_res = client.get(
        "/api/skillbridge/ml/similar-skills",
        params={"skill": "Python", "top_k": 5},
        headers=headers,
    )
    assert sim_res.status_code == 200
    assert len(sim_res.json()["similar_skills"]) == 5
