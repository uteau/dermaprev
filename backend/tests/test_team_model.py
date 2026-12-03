"""Contract + regression tests for the team classifier.

These need the optional ML stack (torch, timm) and the trained checkpoint, so
they are skipped when either is missing. Run with:
    uv run --group ml pytest tests/test_team_model.py -q

Reference probabilities were generated once with DERMAPREV_MC_PASSES=0 (greedy,
deterministic) on the three sample assets, so the comparison is stable.
"""

import json
from pathlib import Path

import pytest
from PIL import Image

from app.analysis.contract import LABELS, Prediction, load_classifier, run_classifier

ASSETS = Path(__file__).resolve().parents[2] / "src" / "assets"
WEIGHTS = Path(__file__).resolve().parents[2] / "ml" / "experiments" / "exp_ce_sampler" / "best.pt"


def _ml_stack_available() -> bool:
    try:
        import timm  # noqa: F401
        import torch  # noqa: F401
    except ImportError:
        return False
    return WEIGHTS.exists()


pytestmark = pytest.mark.skipif(
    not _ml_stack_available(),
    reason="needs torch, timm and ml/experiments/exp_ce_sampler/best.pt",
)

# label order: mel, bcc, akiec, nv, bkl, df, vasc (from run_classifier output)
REFERENCES = {
    "lesion-1.jpg": {"mel": 0.0257, "bcc": 0.0147, "akiec": 0.0785, "nv": 0.7314,
                     "bkl": 0.0173, "df": 0.0504, "vasc": 0.0820},
    "lesion-2.jpg": {"mel": 0.5453, "bcc": 0.0412, "akiec": 0.0739, "nv": 0.1546,
                     "bkl": 0.0155, "df": 0.0634, "vasc": 0.1062},
    "lesion-3.jpg": {"mel": 0.6232, "bcc": 0.1422, "akiec": 0.0345, "nv": 0.0877,
                     "bkl": 0.0353, "df": 0.0367, "vasc": 0.0403},
}


@pytest.fixture(scope="module")
def classifier():
    import os
    os.environ.setdefault("DERMAPREV_MC_PASSES", "0")  # deterministic for regression
    return load_classifier("app.analysis.team:TeamClassifier")


def test_contract_identity(classifier):
    assert classifier.name == "ham10000-efficientnet-b0-v1"
    assert classifier.kind == "team"


def test_output_is_a_valid_prediction(classifier):
    p = run_classifier(classifier, Image.open(ASSETS / "lesion-1.jpg"))
    assert isinstance(p, Prediction)
    assert set(p.probabilities) == set(LABELS)
    assert sum(p.probabilities.values()) == pytest.approx(1.0, abs=0.01)


@pytest.mark.parametrize("name", list(REFERENCES))
def test_reference_probabilities(classifier, name):
    p = run_classifier(classifier, Image.open(ASSETS / name))
    for label, expected in REFERENCES[name].items():
        assert p.probabilities[label] == pytest.approx(expected, abs=0.01), f"{name}:{label}"


def test_high_risk_flags_escalate(classifier):
    # lesion-2 and lesion-3 are melanoma; their mel prob crosses the 0.156 threshold.
    p = run_classifier(classifier, Image.open(ASSETS / "lesion-2.jpg"))
    assert classifier.high_risk_flags(p.probabilities)["mel"] is True
    p = run_classifier(classifier, Image.open(ASSETS / "lesion-1.jpg"))
    assert not any(classifier.high_risk_flags(p.probabilities).values())
