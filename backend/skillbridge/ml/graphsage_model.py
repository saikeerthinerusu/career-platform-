"""GraphSAGE link-prediction model built with PyTorch and PyTorch Geometric."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch_geometric.nn import SAGEConv
from torch_geometric.utils import negative_sampling

from skillbridge.ml import ARTIFACTS_DIR
from skillbridge.ml.graph_builder import LearningGraphBundle, build_learning_graph

DEFAULT_GRAPHSAGE_PARAMS: dict[str, Any] = {
    "hidden_channels": 64,
    "out_channels": 32,
    "aggr": "mean",
    "dropout": 0.3,
    "lr": 0.01,
    "epochs": 100,
    "seed": 42,
}

GRAPHSAGE_ARTIFACT_PATH = ARTIFACTS_DIR / "graphsage.pt"


class GraphSAGEEncoder(nn.Module):
    """Two-layer GraphSAGE encoder with mean aggregation and dropout."""

    def __init__(
        self,
        in_channels: int,
        hidden_channels: int = 64,
        out_channels: int = 32,
        dropout: float = 0.3,
        aggr: str = "mean",
    ) -> None:
        super().__init__()
        self.conv1 = SAGEConv(in_channels, hidden_channels, aggr=aggr)
        self.conv2 = SAGEConv(hidden_channels, out_channels, aggr=aggr)
        self.dropout = nn.Dropout(p=dropout)

    def forward(self, x: torch.Tensor, edge_index: torch.Tensor) -> torch.Tensor:
        x = self.conv1(x, edge_index)
        x = F.relu(x)
        x = self.dropout(x)
        x = self.conv2(x, edge_index)
        return x


def decode_edges(z: torch.Tensor, edge_label_index: torch.Tensor) -> torch.Tensor:
    """Compute dot-product link logits for pairs of node indices."""
    src, dst = edge_label_index[0], edge_label_index[1]
    return (z[src] * z[dst]).sum(dim=-1)


def _to_bidirectional_edge_index(pos_edges_idx: np.ndarray) -> torch.Tensor:
    """Convert shape (E, 2) undirected pairs into bidirectional PyG edge_index (2, 2E)."""
    if len(pos_edges_idx) == 0:
        return torch.empty((2, 0), dtype=torch.long)
    src = torch.tensor(pos_edges_idx[:, 0], dtype=torch.long)
    dst = torch.tensor(pos_edges_idx[:, 1], dtype=torch.long)
    directed_a = torch.stack([src, dst], dim=0)
    directed_b = torch.stack([dst, src], dim=0)
    return torch.cat([directed_a, directed_b], dim=1)


def train_graphsage_link_predictor(
    features: np.ndarray,
    train_pos_edges_idx: np.ndarray,
    hidden_channels: int = 64,
    out_channels: int = 32,
    aggr: str = "mean",
    dropout: float = 0.3,
    lr: float = 0.01,
    epochs: int = 100,
    seed: int = 42,
) -> tuple[GraphSAGEEncoder, torch.Tensor, torch.Tensor, torch.Tensor, list[float]]:
    """Train GraphSAGE on training edges only using BCE link-prediction loss and negative sampling."""
    torch.manual_seed(seed)
    np.random.seed(seed)

    device = torch.device("cpu")
    x = torch.tensor(features, dtype=torch.float32, device=device)
    num_nodes = x.size(0)

    train_pos = torch.tensor(train_pos_edges_idx.T, dtype=torch.long, device=device)
    mp_edge_index = _to_bidirectional_edge_index(train_pos_edges_idx).to(device)

    model = GraphSAGEEncoder(
        in_channels=x.size(1),
        hidden_channels=hidden_channels,
        out_channels=out_channels,
        dropout=dropout,
        aggr=aggr,
    ).to(device)
    optimizer = torch.optim.Adam(model.parameters(), lr=lr)

    loss_history: list[float] = []
    num_pos = train_pos.size(1)

    for _ in range(epochs):
        model.train()
        optimizer.zero_grad()

        z = model(x, mp_edge_index)
        neg_edge_index = negative_sampling(
            edge_index=mp_edge_index,
            num_nodes=num_nodes,
            num_neg_samples=num_pos,
            method="sparse",
        )

        edge_label_index = torch.cat([train_pos, neg_edge_index], dim=1)
        edge_labels = torch.cat(
            [
                torch.ones(num_pos, dtype=torch.float32, device=device),
                torch.zeros(neg_edge_index.size(1), dtype=torch.float32, device=device),
            ]
        )

        logits = decode_edges(z, edge_label_index)
        loss = F.binary_cross_entropy_with_logits(logits, edge_labels)
        loss.backward()
        optimizer.step()
        loss_history.append(float(loss.item()))

    model.eval()
    with torch.no_grad():
        embeddings = model(x, mp_edge_index).cpu()

    return model, embeddings, x.cpu(), mp_edge_index.cpu(), loss_history


def predict_graphsage_scores(
    embeddings: torch.Tensor,
    edge_pairs_idx: np.ndarray,
) -> np.ndarray:
    """Predict link probabilities in [0, 1] for index pairs of shape (N, 2)."""
    if len(edge_pairs_idx) == 0:
        return np.empty(0, dtype=np.float32)
    pairs = torch.tensor(edge_pairs_idx.T, dtype=torch.long)
    with torch.no_grad():
        logits = decode_edges(embeddings, pairs)
        probs = torch.sigmoid(logits).cpu().numpy()
    return probs.astype(np.float32)


def save_graphsage_artifact(
    model: GraphSAGEEncoder,
    embeddings: torch.Tensor,
    bundle: LearningGraphBundle,
    hyperparameters: dict[str, Any],
    loss_history: list[float],
    output_path: Path = GRAPHSAGE_ARTIFACT_PATH,
) -> Path:
    """Save trained GraphSAGE model weights and embeddings to artifacts/graphsage.pt."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "state_dict": model.state_dict(),
        "in_channels": int(bundle.features.shape[1]),
        "hidden_channels": int(hyperparameters["hidden_channels"]),
        "out_channels": int(hyperparameters["out_channels"]),
        "aggr": str(hyperparameters["aggr"]),
        "dropout": float(hyperparameters["dropout"]),
        "lr": float(hyperparameters["lr"]),
        "epochs": int(hyperparameters["epochs"]),
        "seed": int(hyperparameters["seed"]),
        "node_ids": bundle.node_ids,
        "node_to_idx": bundle.node_to_idx,
        "feature_names": bundle.feature_names,
        "node_embeddings": embeddings.cpu().numpy(),
        "final_loss": loss_history[-1] if loss_history else None,
        "loss_history": loss_history,
        "hyperparameters": hyperparameters,
    }
    torch.save(payload, output_path)
    return output_path


def load_graphsage_artifact(artifact_path: Path = GRAPHSAGE_ARTIFACT_PATH) -> dict[str, Any]:
    """Load saved GraphSAGE checkpoint from disk."""
    return torch.load(artifact_path, map_location="cpu", weights_only=False)


def train_and_save_graphsage(
    bundle: LearningGraphBundle | None = None,
    output_path: Path = GRAPHSAGE_ARTIFACT_PATH,
    **kwargs: Any,
) -> dict[str, Any]:
    """Train GraphSAGE on the full undirected SkillBridge graph and save checkpoint."""
    params = {**DEFAULT_GRAPHSAGE_PARAMS, **kwargs}
    if bundle is None:
        bundle = build_learning_graph()

    all_edges_idx = np.array(
        [
            [bundle.node_to_idx[u], bundle.node_to_idx[v]]
            for u, v in sorted({tuple(sorted((a, b))) for a, b in bundle.undirected_graph.edges() if a != b})
        ],
        dtype=np.int64,
    )

    model, embeddings, _, _, loss_history = train_graphsage_link_predictor(
        features=bundle.features,
        train_pos_edges_idx=all_edges_idx,
        hidden_channels=int(params["hidden_channels"]),
        out_channels=int(params["out_channels"]),
        aggr=str(params["aggr"]),
        dropout=float(params["dropout"]),
        lr=float(params["lr"]),
        epochs=int(params["epochs"]),
        seed=int(params["seed"]),
    )
    save_graphsage_artifact(
        model=model,
        embeddings=embeddings,
        bundle=bundle,
        hyperparameters=params,
        loss_history=loss_history,
        output_path=output_path,
    )
    return load_graphsage_artifact(output_path)


if __name__ == "__main__":
    ckpt = train_and_save_graphsage()
    print(
        f"Saved GraphSAGE model: {len(ckpt['node_ids'])} nodes, "
        f"emb_shape={ckpt['node_embeddings'].shape}, final_loss={ckpt['final_loss']:.4f}"
    )
