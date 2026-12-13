"""Graph loader and feature builder reusing the existing SkillBridge NetworkX graph."""

from __future__ import annotations

import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import networkx as nx
import numpy as np

SKILLBRIDGE_DIR = Path(__file__).resolve().parents[1]
if str(SKILLBRIDGE_DIR) not in sys.path:
    sys.path.insert(0, str(SKILLBRIDGE_DIR))

from skillbridge.graph.knowledge_graph import SEED_DIR  # noqa: E402
from skillbridge.graph.module2 import MODULE2_NODE_TYPES, build_module2_graph  # noqa: E402


@dataclass
class LearningGraphBundle:
    """Container holding the undirected learning graph, features, and metadata."""

    directed_graph: nx.MultiDiGraph
    undirected_graph: nx.Graph
    node_ids: list[str]
    node_to_idx: dict[str, int]
    features: np.ndarray
    feature_names: list[str]
    summary: dict[str, Any]


def load_directed_graph(seed_dir: Path = SEED_DIR, include_demo: bool = True) -> nx.MultiDiGraph:
    """Load the existing SkillBridge NetworkX MultiDiGraph via module2 without duplicating CSV loading."""
    m2 = build_module2_graph(seed_dir=seed_dir, include_demo=include_demo)
    return m2.graph


def to_undirected_learning_graph(directed_graph: nx.MultiDiGraph) -> nx.Graph:
    """Convert the directed MultiDiGraph to a simple undirected Graph for representation learning."""
    undirected = nx.Graph()

    for node_id in sorted(directed_graph.nodes()):
        attrs = dict(directed_graph.nodes[node_id])
        undirected.add_node(node_id, **attrs)

    for source, target, attrs in directed_graph.edges(data=True):
        if source == target:
            continue
        relation = attrs.get("relation", "related_to")
        if undirected.has_edge(source, target):
            existing = undirected[source][target]
            rels = set(existing.get("relations", []))
            rels.add(relation)
            existing["relations"] = sorted(rels)
        else:
            undirected.add_edge(
                source,
                target,
                relation=relation,
                relations=[relation],
                provenance=attrs.get("provenance", ""),
            )

    return undirected


def build_node_features(
    graph: nx.Graph,
    include_skill_category: bool = True,
) -> tuple[np.ndarray, list[str], list[str], dict[str, int]]:
    """Build deterministic node feature matrix: one-hot node type + optional one-hot skill category."""
    node_ids = sorted(graph.nodes())
    node_to_idx = {node_id: idx for idx, node_id in enumerate(node_ids)}

    present_types = {str(graph.nodes[n].get("type", "unknown")) for n in node_ids}
    ordered_types = [t for t in MODULE2_NODE_TYPES if t in present_types]
    extra_types = sorted(present_types - set(ordered_types))
    node_types = ordered_types + extra_types
    type_to_col = {t: i for i, t in enumerate(node_types)}

    feature_names = [f"type:{t}" for t in node_types]

    skill_categories: list[str] = []
    category_to_col: dict[str, int] = {}
    if include_skill_category:
        skill_categories = sorted(
            {
                str(graph.nodes[n].get("category", "")).strip()
                for n in node_ids
                if graph.nodes[n].get("type") == "skill"
                and str(graph.nodes[n].get("category", "")).strip()
            }
        )
        offset = len(node_types)
        category_to_col = {cat: offset + i for i, cat in enumerate(skill_categories)}
        feature_names.extend([f"skill_category:{cat}" for cat in skill_categories])

    num_nodes = len(node_ids)
    num_features = len(feature_names)
    features = np.zeros((num_nodes, num_features), dtype=np.float32)

    for idx, node_id in enumerate(node_ids):
        attrs = graph.nodes[node_id]
        node_type = str(attrs.get("type", "unknown"))
        features[idx, type_to_col[node_type]] = 1.0
        if include_skill_category and node_type == "skill":
            cat = str(attrs.get("category", "")).strip()
            if cat in category_to_col:
                features[idx, category_to_col[cat]] = 1.0

    return features, feature_names, node_ids, node_to_idx


def compute_graph_summary(
    directed_graph: nx.MultiDiGraph,
    undirected_graph: nx.Graph,
) -> dict[str, Any]:
    """Compute node counts by type and edge counts by relation type."""
    nodes_by_type = Counter(
        str(attrs.get("type", "unknown"))
        for _, attrs in directed_graph.nodes(data=True)
    )
    directed_edges_by_type = Counter(
        str(attrs.get("relation", "unknown"))
        for _, _, attrs in directed_graph.edges(data=True)
    )
    undirected_edges_by_type = Counter(
        str(attrs.get("relation", "unknown"))
        for _, _, attrs in undirected_graph.edges(data=True)
    )

    return {
        "directed_node_count": directed_graph.number_of_nodes(),
        "directed_edge_count": directed_graph.number_of_edges(),
        "undirected_node_count": undirected_graph.number_of_nodes(),
        "undirected_edge_count": undirected_graph.number_of_edges(),
        "nodes_by_type": dict(sorted(nodes_by_type.items())),
        "directed_edges_by_type": dict(sorted(directed_edges_by_type.items())),
        "undirected_edges_by_type": dict(sorted(undirected_edges_by_type.items())),
    }


def build_learning_graph(
    seed_dir: Path = SEED_DIR,
    include_demo: bool = True,
    include_skill_category: bool = True,
) -> LearningGraphBundle:
    """Load the SkillBridge graph, convert it to undirected, and extract node features."""
    directed = load_directed_graph(seed_dir=seed_dir, include_demo=include_demo)
    undirected = to_undirected_learning_graph(directed)
    features, feature_names, node_ids, node_to_idx = build_node_features(
        undirected,
        include_skill_category=include_skill_category,
    )
    summary = compute_graph_summary(directed, undirected)
    return LearningGraphBundle(
        directed_graph=directed,
        undirected_graph=undirected,
        node_ids=node_ids,
        node_to_idx=node_to_idx,
        features=features,
        feature_names=feature_names,
        summary=summary,
    )


def resolve_node_id(graph: nx.Graph, identifier_or_name: str, node_type: str | None = None) -> str | None:
    """Resolve either an exact graph node ID or case-insensitive node name."""
    if not isinstance(identifier_or_name, str):
        return None
    candidate = identifier_or_name.strip()
    if not candidate:
        return None
    if candidate in graph.nodes:
        if node_type is None or graph.nodes[candidate].get("type") == node_type:
            return candidate
    normalized = candidate.casefold()
    for nid, attrs in graph.nodes(data=True):
        if node_type is not None and attrs.get("type") != node_type:
            continue
        if str(attrs.get("name", "")).casefold() == normalized:
            return nid
    return None
