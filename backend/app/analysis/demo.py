"""Clasificador de prueba: resultados simulados y reproducibles, sin modelo real.

Las tres fotos de ejemplo (src/assets/lesion-*.jpg) se reconocen por el SHA-256 de
sus píxeles RGB tras `load_image` y dan siempre bajo, alto y medio. Cualquier otra
foto recibe siete pesos derivados de ese mismo hash, así que repite su resultado.
"""

import hashlib

from PIL import Image

from app.analysis.contract import LABELS, Prediction

# hashlib.sha256(load_image(lesion-N.jpg).tobytes()).hexdigest()
SCENARIOS: dict[str, dict[str, float]] = {
    # lesion-1.jpg → bajo: lunar con confianza alta.
    "cf14c6fd1fea50682b90a394be54d41ea606b65b7992297c3430f2575dfae76f": {
        "nv": 0.84, "bkl": 0.06, "mel": 0.04, "df": 0.02, "vasc": 0.02, "bcc": 0.01, "akiec": 0.01,
    },
    # lesion-2.jpg → alto: melanoma como categoría más probable.
    "e6928db0722fd270b0dca8921184a7ecfb0d3d398ce4101b1705d2c57c5b9dbb": {
        "mel": 0.58, "nv": 0.22, "bcc": 0.07, "bkl": 0.06, "akiec": 0.04, "df": 0.02, "vasc": 0.01,
    },
    # lesion-3.jpg → medio: lunar, pero con confianza por debajo de 0,70.
    "87b5a8792817b008a4a695acf5241312e26e25e6e3210da9d96d80c48524a09e": {
        "nv": 0.46, "mel": 0.22, "bkl": 0.14, "bcc": 0.06, "akiec": 0.05, "df": 0.04, "vasc": 0.03,
    },
}


class DemoClassifier:
    name = "demo"
    kind = "demo"

    def predict(self, image: Image.Image) -> Prediction:
        digest = hashlib.sha256(image.convert("RGB").tobytes()).digest()
        scenario = SCENARIOS.get(digest.hex())
        if scenario is not None:
            return Prediction(dict(scenario))
        # Elevar al cubo separa los pesos para que no salga siempre un reparto casi uniforme.
        weights = [(b + 1) ** 3 for b in digest[: len(LABELS)]]
        total = sum(weights)
        return Prediction({label: w / total for label, w in zip(LABELS, weights)})
