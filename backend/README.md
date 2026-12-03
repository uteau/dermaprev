# Backend de DermaPrev

API FastAPI con SQLite. El arranque y las variables de entorno están en el
[README principal](../README.md). Los comandos de esta página se ejecutan desde
`backend/`.

## Módulos

| Módulo | Responsabilidad | Código |
|---|---|---|
| Autenticación | Registro, sesión, bloqueo, perfil y borrado de cuenta | `app/auth/` |
| Imágenes | Validar la foto en memoria: formato, tamaño y orientación | `app/images/` |
| Análisis | Contrato del modelo, clasificador y regla de niveles (Tabla 7) | `app/analysis/` |
| Recomendaciones | Mensaje predefinido por nivel | `app/recommendations/` |
| Historial | Rutas `/api/analyses` y análisis guardados | `app/history/` |

Compartido: `app/main.py` (arma la aplicación), `app/config.py` (variables),
`app/db.py` (base de datos) y `app/limits.py` (rechaza subidas demasiado grandes
antes de leerlas).

La foto nunca llega a disco, base de datos ni registros. De cada análisis se
guarda solo el resultado.

## API

Con el servidor en marcha, la documentación interactiva está en
<http://127.0.0.1:8000/docs>. Esa página carga sus recursos desde internet; sin
conexión, usa <http://127.0.0.1:8000/openapi.json>.

| Método y ruta | Qué hace | Errores |
|---|---|---|
| `POST /api/auth/register` | Crea la cuenta e inicia sesión | 409, 422 |
| `POST /api/auth/login` | Inicia sesión | 401, 422, 429 |
| `POST /api/auth/logout` | Cierra la sesión | |
| `GET /api/profile` | Datos de la cuenta | 401 |
| `PATCH /api/profile` | Cambia nombre o fecha de nacimiento | 401, 422 |
| `DELETE /api/profile` | Borra la cuenta y sus análisis | 401 |
| `POST /api/analyses` | Analiza la foto (multipart, campo `image`) | 401, 413, 415, 422, 503 |
| `GET /api/analyses` | Historial, recientes primero | 401 |
| `GET /api/analyses/{id}` | Un análisis | 401, 404 |
| `POST /api/analyses/{id}/warning` | Registra el aviso: `shown` o `confirmed` | 401, 404, 422 |

- Los errores tienen la forma `{"detail": "..."}`, con un texto en español para
  mostrar.
- La sesión va en la cookie `dermaprev_session` (`HttpOnly`, `SameSite=Lax`) y
  expira tras 60 minutos sin actividad.
- Cinco contraseñas incorrectas seguidas bloquean la cuenta 15 minutos.
- La foto debe ser JPEG o PNG, de al menos 512 × 512 píxeles y como máximo 5 MB y
  40 000 000 de píxeles.

## Regla de niveles

Vive en `app/analysis/rules.py`. La categoría principal es la de mayor
probabilidad; en un empate gana una de riesgo alto.

| Nivel | Condición, en este orden |
|---|---|
| Alto | Alguna clase de riesgo (`mel`, `bcc`, `akiec`) cruza su umbral clínico calibrado (si el clasificador expone `high_risk_flags`), o la categoría principal es de riesgo alto |
| Bajo | Confianza ≥ `DERMAPREV_CONFIDENCE_MIN` y, si hay incertidumbre y umbral, incertidumbre ≤ `DERMAPREV_UNCERTAINTY_MAX` |
| Medio | Todo lo demás |

El primer criterio es la regla de **sensibilidad alta** para screening: un modelo
con umbrales ajustados (`TeamClassifier`) marca "alto" aunque la clase de riesgo no
sea la de mayor probabilidad. Sin `high_risk_flags` (por ejemplo el clasificador de
prueba), el comportamiento es el de la Tabla 7.

## Contrato del modelo

Definido en `app/analysis/contract.py`:

```python
@dataclass(frozen=True)
class Prediction:
    probabilities: dict[str, float]   # una por etiqueta, suman 1 (± 0,01)
    uncertainty: float | None = None  # opcional, por ejemplo con MC Dropout

class Classifier(Protocol):
    name: str                                    # "efficientnet-b0-ham10000-v1"
    kind: Literal["demo", "provisional", "team"]
    def predict(self, image: PIL.Image.Image) -> Prediction: ...
```

| Etiqueta | Nombre en pantalla | Nivel alto |
|---|---|---|
| `mel` | Melanoma | Sí |
| `bcc` | Carcinoma basocelular | Sí |
| `akiec` | Queratosis actínica o carcinoma intraepitelial | Sí |
| `nv` | Lunar (nevus) | No |
| `bkl` | Queratosis benigna | No |
| `df` | Dermatofibroma | No |
| `vasc` | Lesión vascular | No |

Lo que debe cumplir la clase:

- Se crea sin argumentos y carga los pesos una sola vez, al arrancar. Los pesos
  van en `weights/` (no se versionan), en formato safetensors y con su hash
  SHA-256 verificado.
- `predict` recibe la foto en RGB, derecha y con al menos 512 × 512 píxeles.
  Redimensionar y normalizar le toca al modelo.
- `predict` puede ejecutarse en dos hilos a la vez.
- Las etiquetas que falten cuentan como 0.
- `kind` decide la marca en pantalla: usa `"team"` solo para el modelo entrenado
  por el equipo y `"provisional"` para un modelo público.

La API responde 503 y no guarda nada si `predict` lanza una excepción, tarda más
de 15 segundos o devuelve etiquetas desconocidas, valores fuera de 0 a 1, `NaN`
o una suma distinta de 1. Una llamada colgada sigue ocupando su hilo: con dos
colgadas, todos los análisis fallan hasta reiniciar el backend.

`app/analysis/demo.py` es un ejemplo completo. Para probar una clase nueva antes
de activarla, cambia el valor de `modelo`:

```bash
uv run python -c '
from app.analysis.contract import load_classifier, run_classifier
from app.images.validate import load_image
modelo = "app.analysis.demo:DemoClassifier"
foto = load_image(open("../src/assets/lesion-1.jpg", "rb").read())
print(run_classifier(load_classifier(modelo), foto))
'
```

Las librerías que necesite el modelo se añaden con `uv add`.

## Modelo del equipo

`app/analysis/team.py` (`TeamClassifier`, `kind = "team"`) expone el clasificador
EfficientNet-B0 entrenado sobre HAM10000. Delega la inferencia en
`app/analysis/timm_classifier.py`, que aplica el mismo preprocesado que el
entrenamiento, MC-Dropout para la incertidumbre y los umbrales clínicos de
`thresholds.json` vía `high_risk_flags`.

- Requiere `torch` y `timm` en el entorno del backend, y el checkpoint
  `ml/experiments/exp_ce_sampler/best.pt`.
- Datos, métricas (sensibilidad por clase de riesgo), umbrales y limitaciones en
  [MODEL_CARD.md](MODEL_CARD.md).
- Las pruebas de `tests/test_team_model.py` se saltan si faltan `torch`/`timm` o el
  checkpoint; con el grupo `ml` instalado se ejecutan y comparan tres imágenes con
  sus salidas de referencia.

```bash
DERMAPREV_MODEL=app.analysis.team:TeamClassifier uv run --group ml uvicorn app.main:create_app --factory --port 8000
```

Este clasificador **no se versiona con los pesos**: si `best.pt` no existe, el
arranque falla con un `ModelError` que nombra la variable.

## Base de datos y pruebas

```bash
uv run pytest -q                  # pruebas
uv run alembic upgrade head       # crea o actualiza las tablas
uv run alembic revision --autogenerate -m "descripcion"   # tras cambiar un modelo
```

Una prueba falla si los modelos de SQLAlchemy difieren de las migraciones.
