"""Evaluation runner that writes JSON, Markdown, LaTeX tabular, and ROC curve outputs."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

from skillbridge.ml import RESULTS_DIR
from skillbridge.ml.graph_builder import build_learning_graph
from skillbridge.ml.link_prediction import DEFAULT_SEEDS, METHOD_NAMES, run_benchmark

RESULTS_JSON_PATH = RESULTS_DIR / "link_prediction_results.json"
RESULTS_MD_PATH = RESULTS_DIR / "link_prediction_results.md"
RESULTS_TEX_PATH = RESULTS_DIR / "link_prediction_table.tex"
ROC_PNG_PATH = RESULTS_DIR / "roc_curves.png"

METRIC_COLUMNS = [
    ("auc_roc", "AUC-ROC"),
    ("average_precision", "AP"),
    ("f1", "F1"),
    ("accuracy", "Accuracy"),
    ("hits_at_10", "Hits@10"),
    ("precision_at_10", "Precision@10"),
]


def _format_mean_std_md(mean: float, std: float) -> str:
    return f"{mean:.3f} ± {std:.3f}"


def _format_mean_std_tex(mean: float, std: float) -> str:
    return f"{mean:.3f} $\\pm$ {std:.3f}"


def build_markdown_report(results: dict[str, Any]) -> str:
    """Render a concise Markdown report with the comparison table."""
    gs = results["graph_summary"]
    lines = [
        "# SkillBridge Graph Link Prediction Evaluation",
        "",
        f"- **Nodes:** {gs['undirected_node_count']} | **Undirected Edges:** {gs['undirected_edge_count']} | **Directed Edges:** {gs['directed_edge_count']}",
        f"- **Split:** 80% Train ({results['split']['train_pos_edges']}) / 10% Validation ({results['split']['val_pos_edges']}) / 10% Test ({results['split']['test_pos_edges']}) with 1:1 random negative sampling",
        f"- **Seeds:** {', '.join(str(s) for s in results['seeds'])}",
        f"- **Best Method (by AUC-ROC):** {results['best_method']}",
        "",
        "## Results (Mean ± Std over 5 Seeds)",
        "",
        "| Method | AUC-ROC | AP | F1 | Accuracy | Hits@10 | Precision@10 |",
        "| --- | :---: | :---: | :---: | :---: | :---: | :---: |",
    ]

    for method in METHOD_NAMES:
        summary = results["methods"][method]["summary"]
        cells = [_format_mean_std_md(summary[key]["mean"], summary[key]["std"]) for key, _ in METRIC_COLUMNS]
        lines.append(f"| {method} | " + " | ".join(cells) + " |")

    lines.append("")
    return "\n".join(lines)


def build_latex_tabular(results: dict[str, Any]) -> str:
    """Build ONLY the LaTeX tabular environment requested for the report."""
    lines = [
        r"\begin{tabular}{|l|c|c|c|c|c|c|}",
        r"\hline",
        r"Method & AUC-ROC & AP & F1 & Accuracy & Hits@10 & Precision@10 \\",
        r"\hline",
    ]
    for method in METHOD_NAMES:
        summary = results["methods"][method]["summary"]
        cells = [_format_mean_std_tex(summary[key]["mean"], summary[key]["std"]) for key, _ in METRIC_COLUMNS]
        lines.append(f"{method} & " + " & ".join(cells) + r" \\")
        lines.append(r"\hline")
    lines.append(r"\end{tabular}")
    return "\n".join(lines) + "\n"


def plot_roc_curves(results: dict[str, Any], output_path: Path = ROC_PNG_PATH) -> Path:
    """Plot mean ROC curves with +/- 1 std bands across the 5 random seeds."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fpr_grid = np.linspace(0.0, 1.0, 200)

    colors = {
        "Common Neighbours": "#64748b",
        "Node2Vec + Logistic Regression": "#2563eb",
        "GraphSAGE": "#16a34a",
    }

    fig, ax = plt.subplots(figsize=(7.5, 5.5), dpi=180)
    for method in METHOD_NAMES:
        seed_curves = results["roc_curves"][method]
        tprs = []
        for curve in seed_curves:
            interp_tpr = np.interp(fpr_grid, curve["fpr"], curve["tpr"])
            interp_tpr[0] = 0.0
            interp_tpr[-1] = 1.0
            tprs.append(interp_tpr)
        tprs_arr = np.vstack(tprs)
        mean_tpr = np.mean(tprs_arr, axis=0)
        std_tpr = np.std(tprs_arr, axis=0, ddof=1) if len(tprs_arr) > 1 else np.zeros_like(mean_tpr)

        auc_summary = results["methods"][method]["summary"]["auc_roc"]
        label = f"{method} (AUC = {auc_summary['mean']:.3f} ± {auc_summary['std']:.3f})"
        color = colors.get(method, "#0f172a")
        ax.plot(fpr_grid, mean_tpr, label=label, color=color, linewidth=2.2)
        ax.fill_between(
            fpr_grid,
            np.clip(mean_tpr - std_tpr, 0.0, 1.0),
            np.clip(mean_tpr + std_tpr, 0.0, 1.0),
            color=color,
            alpha=0.14,
        )

    ax.plot([0, 1], [0, 1], linestyle="--", color="#94a3b8", linewidth=1.2, label="Random Baseline (AUC = 0.500)")
    ax.set_xlim([0.0, 1.0])
    ax.set_ylim([0.0, 1.02])
    ax.set_xlabel("False Positive Rate", fontsize=11)
    ax.set_ylabel("True Positive Rate", fontsize=11)
    ax.set_title("SkillBridge Link Prediction ROC Curves (5-Seed Mean ± Std)", fontsize=12, fontweight="bold")
    ax.legend(loc="lower right", fontsize=9, frameon=True)
    ax.grid(True, linestyle=":", alpha=0.5)
    fig.tight_layout()
    fig.savefig(output_path, dpi=180)
    plt.close(fig)
    return output_path


def run_evaluation(
    seeds: list[int] | None = None,
    results_dir: Path = RESULTS_DIR,
) -> dict[str, Any]:
    """Run full benchmark and write JSON, Markdown, LaTeX table, and ROC curve plot."""
    results_dir.mkdir(parents=True, exist_ok=True)
    bundle = build_learning_graph()
    raw_results = run_benchmark(seeds=seeds or DEFAULT_SEEDS, bundle=bundle)

    # Keep roc_curves out of JSON summary payload? Wait: keeping compact or separate is good;
    # let's keep JSON clean by storing everything except raw point-by-point roc arrays, or keep all?
    # Actually keeping roc_curves makes the JSON self-contained and is only ~50KB. Let's include it!
    json_path = results_dir / "link_prediction_results.json"
    md_path = results_dir / "link_prediction_results.md"
    tex_path = results_dir / "link_prediction_table.tex"
    png_path = results_dir / "roc_curves.png"

    json_payload = {k: v for k, v in raw_results.items() if k != "roc_curves"}
    json_path.write_text(json.dumps(json_payload, indent=2) + "\n", encoding="utf-8")
    md_path.write_text(build_markdown_report(raw_results), encoding="utf-8")
    tex_path.write_text(build_latex_tabular(raw_results), encoding="utf-8")
    plot_roc_curves(raw_results, output_path=png_path)

    return json_payload


if __name__ == "__main__":
    summary = run_evaluation()
    print(build_markdown_report(summary))
