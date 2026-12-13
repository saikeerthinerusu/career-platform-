"""End-to-end training and evaluation entrypoint: `python -m skillbridge.ml.run_all`."""

from __future__ import annotations

import json

from skillbridge.ml.evaluate import build_markdown_report, run_evaluation
from skillbridge.ml.graph_builder import build_learning_graph
from skillbridge.ml.graphsage_model import train_and_save_graphsage
from skillbridge.ml.link_prediction import train_and_save_node2vec_lr_classifier
from skillbridge.ml.node2vec_model import train_and_save_node2vec
from skillbridge.ml.predictor import clear_predictor_cache


def run_all() -> dict:
    """Train Node2Vec, GraphSAGE, and LR artifacts, run 5-seed benchmark, and write reports."""
    print("1/4 Loading SkillBridge knowledge graph...")
    bundle = build_learning_graph()
    print("Graph Summary:")
    print(json.dumps(bundle.summary, indent=2))
    print(f"Node feature matrix shape: {bundle.features.shape}")

    print("\n2/4 Training full-graph Node2Vec embeddings & LR classifier...")
    n2v_artifact = train_and_save_node2vec(graph=bundle.undirected_graph)
    train_and_save_node2vec_lr_classifier(
        embeddings=n2v_artifact["embeddings"],
        graph=bundle.undirected_graph,
    )

    print("\n3/4 Training full-graph GraphSAGE link-prediction model...")
    train_and_save_graphsage(bundle=bundle)

    print("\n4/4 Running 5-seed link-prediction evaluation (Common Neighbours vs Node2Vec+LR vs GraphSAGE)...")
    results = run_evaluation()
    clear_predictor_cache()

    print("\n" + build_markdown_report(results))
    return results


if __name__ == "__main__":
    run_all()
