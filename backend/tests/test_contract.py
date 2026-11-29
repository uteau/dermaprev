import pytest
from PIL import Image

from app.analysis.contract import LABELS, ModelError, Prediction, load_classifier, run_classifier


class Fake:
    name, kind = "fake", "team"

    def __init__(self, out):
        self.out = out

    def predict(self, image):
        if isinstance(self.out, Exception):
            raise self.out
        return self.out


IMG = Image.new("RGB", (512, 512), (120, 80, 60))


@pytest.mark.parametrize("out", [
    None, {"nv": 1.0}, Prediction({}), Prediction({"desconocida": 1.0}),
    Prediction({"mel": float("nan"), "nv": 1.0}), Prediction({"mel": 1.4, "nv": -0.4}),
    Prediction({"mel": 0.2, "nv": 0.2}), Prediction({"nv": 1.0}, uncertainty=-1.0),
    RuntimeError("sin memoria"),
])
def test_invalid_output_raises_model_error(out):
    with pytest.raises(ModelError):
        run_classifier(Fake(out), IMG)


def test_missing_labels_are_zero():
    p = run_classifier(Fake(Prediction({"mel": 0.3, "nv": 0.7})), IMG)
    assert p.probabilities["bcc"] == 0.0 and set(p.probabilities) == set(LABELS)


@pytest.mark.parametrize("path", ["sin_dos_puntos", "app.no_existe:X", "app.analysis.demo:NoExiste"])
def test_bad_path_names_the_variable(path):
    with pytest.raises(ModelError, match="DERMAPREV_MODEL"):
        load_classifier(path)


def test_loads_demo_classifier():
    c = load_classifier("app.analysis.demo:DemoClassifier")
    assert (c.name, c.kind) == ("demo", "demo")
