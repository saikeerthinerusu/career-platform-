"""Graph-learning ML package for SkillBridge knowledge graph link prediction and recommendations."""

from pathlib import Path

ML_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = ML_DIR / "artifacts"
RESULTS_DIR = ML_DIR / "results"

__all__ = [
    "ML_DIR",
    "ARTIFACTS_DIR",
    "RESULTS_DIR",
]
