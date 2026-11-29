from pathlib import Path

import pytest
from PIL import Image

from app.analysis.contract import run_classifier
from app.analysis.demo import DemoClassifier
from app.images.validate import load_image

ASSETS = Path(__file__).parents[2] / "src" / "assets"
IMG = Image.new("RGB", (512, 512), (120, 80, 60))


def predict(name):
    return run_classifier(DemoClassifier(), load_image((ASSETS / name).read_bytes()))


@pytest.mark.parametrize("name,top", [("lesion-1.jpg", "nv"), ("lesion-2.jpg", "mel"), ("lesion-3.jpg", "nv")])
def test_sample_scenarios(name, top):
    p = predict(name)
    assert max(p.probabilities, key=p.probabilities.get) == top


def test_scenario_confidences():
    conf = lambda n: max(predict(n).probabilities.values())
    assert conf("lesion-1.jpg") >= 0.70 and conf("lesion-3.jpg") < 0.70


def test_other_images_are_stable():
    c = DemoClassifier()
    assert run_classifier(c, IMG) == run_classifier(c, IMG)


def test_other_images_differ():
    c = DemoClassifier()
    other = Image.new("RGB", (512, 512), (10, 20, 30))
    assert run_classifier(c, IMG) != run_classifier(c, other)
