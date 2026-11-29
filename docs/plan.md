# DermaPrev MVP: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una demo local de DermaPrev, sin Lovable, que implementa el flujo CU-04 del Informe de Formulación con las simplificaciones de [reporte.md](reporte.md).

**Architecture:** El frontend actual llama a `/api` a través del proxy de Vite. FastAPI, organizado en cinco módulos, valida la foto en memoria, la clasifica mediante un `Classifier` intercambiable, aplica la regla de la Tabla 7, elige un mensaje predefinido y guarda el análisis sin la foto.

**Tech Stack:** React 19, TanStack Start/Router/Query, Vite 8, Tailwind 4, Vitest; Python 3.12, uv, FastAPI, SQLAlchemy 2, Alembic, argon2-cffi, Pillow, pytest.

**Spec:** [reporte.md](reporte.md)

## Global Constraints

- Trabajar en la rama `demo-sin-lovable`. No reescribir el historial publicado ni fusionar en `main` antes de la tarea 10.
- Backend en `backend/`, Python `>=3.12,<3.13` con uv. Frontend con npm; se elimina Bun.
- Textos en español. Errores con la forma `{"detail": "..."}`.
- Niveles `bajo`, `medio` y `alto`. Umbral de confianza 0,70 (`DERMAPREV_CONFIDENCE_MIN`).
- La foto nunca llega a disco, base de datos ni registros.
- Imagen: JPEG o PNG, al menos 512 × 512, como máximo 5 MB (`5 * 1024 * 1024`) y 40 000 000 píxeles. El navegador reduce las mayores de 5 MB a 2.048 px en el lado mayor.
- Contraseña: 8 caracteres o más, con letras y números. Bloqueo de 15 minutos tras 5 fallos consecutivos.
- Sesión: cookie `dermaprev_session`, `HttpOnly`, `SameSite=Lax`, que expira tras 60 minutos sin actividad.
- Mensajes de nivel, aviso, Salud Responde (600 360 7777) y descargo, copiados literalmente del reporte.
- API en `127.0.0.1:8000`; frontend en el puerto 8080.
- `/chats` sigue siendo la ruta de layout: lista o análisis en móvil, barra lateral en escritorio.
- Los pasos **(manual)** los hace una persona con acceso a la cuenta.

## Review Focus

1. Doble clic en "Usar foto" o en "Reintentar": se crea un solo análisis. (Tarea 7)
2. Foto girada por EXIF, PNG con transparencia o foto de 4000 × 3000 de 6 MB: llega derecha y en RGB, y la grande se reduce en el navegador sin rechazarse. (Tareas 3 y 7)
3. Empate o casi empate entre una clase maligna y una benigna: gana el nivel alto. (Tarea 4)
4. El clasificador devuelve NaN, etiquetas desconocidas o se cuelga: 503 en el servidor, error a los 20 s en el navegador, y no se guarda nada. (Tareas 3, 5 y 7)
5. La sesión caduca entre elegir la foto y enviarla: se pide iniciar sesión, sin presentarlo como un fallo del análisis. (Tarea 7)

## Estructura de archivos

```
backend/
  pyproject.toml, alembic.ini, migrations/
  app/main.py              create_app y routers
  app/config.py            Settings
  app/db.py                engine, sesión, Base
  app/auth/                models.py, security.py, routes.py   (cuentas, sesiones, perfil)
  app/images/validate.py   load_image
  app/analysis/            contract.py, demo.py, pretrained.py, team.py, rules.py
  app/recommendations/     predefined.py
  app/history/             models.py, routes.py                 (/api/analyses)
  tests/
src/lib/api.ts             cliente y tipos
src/lib/image.ts           validación y reducción en el navegador
src/hooks/use-auth.ts      sesión con TanStack Query
src/routes/perfil.tsx      perfil y borrado de cuenta
```

Se eliminan: `src/integrations/`, `src/lib/dermaprev-data.ts`, `src/lib/lovable-error-reporting.ts`, `src/routes/{recuperar,nueva-contrasena}.tsx`, `supabase/`, `drizzle/`, `drizzle.config.ts`, `.lovable/`, `bun.lock`, `bunfig.toml` y `.env`. Las tres `src/assets/lesion-*.jpg` se quedan como fotos de ejemplo.

## Orden y reparto

| Tarea | Depende de | Rol |
|---|---|---|
| 1. Base del backend y cuentas | | Backend |
| 2. Perfil y borrado de cuenta | 1 | Backend |
| 3. Imagen, contrato y clasificador de prueba | | Backend |
| 4. Regla de niveles y mensajes | 3 | Backend |
| 5. Análisis e historial | 1, 3, 4 | Backend |
| 6. Frontend sin Lovable: acceso y perfil | 1, 2 | Frontend |
| 7. Nuevo análisis, aviso e historial | 5, 6 | Frontend |
| 8. Modelo público provisional (opcional) | 3 | Modelo |
| 9. Modelo del equipo | 3 y la entrega | Modelo |
| 10. Documentación y ensayo | 7 | Todos |

---

### Task 1: Base del backend y cuentas

**Files:**
- Create: `backend/pyproject.toml`, `backend/alembic.ini`, `backend/migrations/`, `backend/app/{__init__,main,config,db}.py`, `backend/app/auth/{__init__,models,security,routes}.py`, `backend/tests/{conftest,test_auth}.py`
- Modify: `.gitignore`

**Interfaces:**
- Produces: `Settings(database_url: str, model: str, confidence_min: float, uncertainty_max: float | None)` y `Settings.from_env()`. Variables: `DATABASE_URL` (por defecto `sqlite:///<backend>/data/dermaprev.db`), `DERMAPREV_MODEL` (`app.analysis.demo:DemoClassifier`), `DERMAPREV_CONFIDENCE_MIN` (`0.70`), `DERMAPREV_UNCERTAINTY_MAX` (sin definir).
- Produces: `create_app(settings: Settings | None = None) -> FastAPI`; `Base`; dependencia `get_session() -> Iterator[sqlalchemy.orm.Session]`.
- Produces: modelos `User` y `AuthSession`; dependencia `current_user() -> User`, que da 401 y renueva `last_seen_at`.
- Produces: `user_out(user: User) -> dict` con `{id, name, email, birthDate}`.
- Produces (pytest): `settings`, `client`, `register(client, **overrides)` y `VALID` (datos de registro válidos). Crean las tablas con `Base.metadata.create_all` sobre un SQLite en `tmp_path`.

- [x] **Step 1: Crear rama y proyecto**

```bash
git switch -c demo-sin-lovable
mkdir -p backend && cd backend
uv init --bare --python 3.12
uv add fastapi "uvicorn[standard]" sqlalchemy alembic argon2-cffi pillow python-multipart
uv add --dev pytest httpx
uv run alembic init migrations
```

Fijar `requires-python = ">=3.12,<3.13"` y `[tool.pytest.ini_options] pythonpath = ["."]`. En `migrations/env.py`, tomar `target_metadata = Base.metadata` y la URL de `Settings`. Añadir a `.gitignore`: `.env`, `backend/data/`, `backend/weights/`, `.venv`, `__pycache__`, `.pytest_cache`.

- [x] **Step 2: Escribir `test_auth.py`**

```python
VALID = {"name": "Ana Paz", "email": "Ana@Example.com", "password": "segura123",
         "passwordConfirm": "segura123", "isAdult": True, "consent": True}

def test_register_starts_session(client):
    r = client.post("/api/auth/register", json=VALID)
    assert r.status_code == 201
    assert r.json() == {"id": ANY, "name": "Ana Paz", "email": "ana@example.com", "birthDate": None}
    cookie = r.headers["set-cookie"].lower()
    assert "dermaprev_session=" in cookie and "httponly" in cookie and "samesite=lax" in cookie
    assert client.get("/api/profile").status_code == 200

@pytest.mark.parametrize("field,value,detail", [
    ("password", "solotexto", "La contraseña debe tener al menos 8 caracteres, con letras y números."),
    ("password", "12345678", "La contraseña debe tener al menos 8 caracteres, con letras y números."),
    ("password", "abc123", "La contraseña debe tener al menos 8 caracteres, con letras y números."),
    ("passwordConfirm", "otra1234", "Las contraseñas no coinciden."),
    ("consent", False, "Debes aceptar el consentimiento informado."),
    ("isAdult", False, "DermaPrev es solo para personas mayores de 18 años."),
    ("email", "no-es-correo", "Escribe un correo válido."),
    ("name", "   ", "Escribe tu nombre."),
])
def test_register_validation(client, field, value, detail):
    r = client.post("/api/auth/register", json={**VALID, field: value})
    assert r.status_code == 422 and r.json() == {"detail": detail}

def test_duplicate_email_is_409(client):
    client.post("/api/auth/register", json=VALID)
    r = client.post("/api/auth/register", json={**VALID, "email": "ANA@example.com"})
    assert r.status_code == 409 and r.json() == {"detail": "Ya existe una cuenta con ese correo."}

def test_consent_date_and_hash_are_stored(client, settings):
    client.post("/api/auth/register", json=VALID)
    with Session(create_engine(settings.database_url)) as s:
        user = s.scalars(select(User)).one()
    assert user.consent_at is not None
    assert user.password_hash.startswith("$argon2") and "segura123" not in user.password_hash

def test_login_errors_are_generic(client):
    client.post("/api/auth/register", json=VALID)
    client.post("/api/auth/logout")
    bad = client.post("/api/auth/login", json={"email": VALID["email"], "password": "incorrecta1"})
    none = client.post("/api/auth/login", json={"email": "x@example.com", "password": "incorrecta1"})
    assert bad.status_code == none.status_code == 401
    assert bad.json() == none.json() == {"detail": "Correo o contraseña incorrectos."}

def test_lockout_after_five_failures(client, freezer):
    client.post("/api/auth/register", json=VALID)
    client.post("/api/auth/logout")
    for _ in range(5):
        client.post("/api/auth/login", json={"email": VALID["email"], "password": "incorrecta1"})
    ok = {"email": VALID["email"], "password": "segura123"}
    r = client.post("/api/auth/login", json=ok)
    assert r.status_code == 429
    assert r.json() == {"detail": "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo."}
    freezer.tick(timedelta(minutes=15, seconds=1))
    assert client.post("/api/auth/login", json=ok).status_code == 200

def test_success_resets_failure_count(client):
    client.post("/api/auth/register", json=VALID)
    client.post("/api/auth/logout")
    ok = {"email": VALID["email"], "password": "segura123"}
    for _ in range(4):
        client.post("/api/auth/login", json={**ok, "password": "incorrecta1"})
    client.post("/api/auth/login", json=ok)
    client.post("/api/auth/login", json={**ok, "password": "incorrecta1"})
    assert client.post("/api/auth/login", json=ok).status_code == 200

def test_session_expires_after_60_idle_minutes(client, freezer):
    client.post("/api/auth/register", json=VALID)
    freezer.tick(timedelta(minutes=59))
    assert client.get("/api/profile").status_code == 200   # renueva
    freezer.tick(timedelta(minutes=59))
    assert client.get("/api/profile").status_code == 200
    freezer.tick(timedelta(minutes=61))
    assert client.get("/api/profile").status_code == 401

def test_logout_invalidates_token(client):
    client.post("/api/auth/register", json=VALID)
    token = client.cookies["dermaprev_session"]
    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set("dermaprev_session", token)
    assert client.get("/api/profile").status_code == 401

def test_migrations_match_models(settings):
    command.upgrade(alembic_config(settings), "head")
    command.check(alembic_config(settings))  # falla si los modelos difieren de las migraciones
```

`/api/profile` (GET) se implementa en esta tarea, porque las pruebas lo usan. Añadir `pytest-freezer` a las dependencias de desarrollo.

- [x] **Step 3: Verificar que fallan.** Run: `cd backend && uv run pytest -q`. Expected: error al importar `app.main`.

- [x] **Step 4: Implementar.** Usar `argon2.PasswordHasher` y un token `secrets.token_urlsafe(32)` guardado como SHA-256. Hora con `datetime.now(UTC)`, para que `freezer` la controle. Validar el correo con una expresión simple (`^[^@\s]+@[^@\s]+\.[^@\s]+$`), sin dependencia extra. Un manejador de `RequestValidationError` devuelve el primer mensaje como `detail`, o "Revisa los datos enviados." si no tiene uno propio. Con SQLite, activar `PRAGMA foreign_keys=ON` en cada conexión. Crear la primera migración con `uv run alembic revision --autogenerate -m "users and sessions"`.

- [x] **Step 5: Verificar.** Run: `uv run pytest -q`. Expected: todas pasan.

- [x] **Step 6: Commit.** `git add backend .gitignore && git commit -m "feat: add FastAPI backend with accounts"`

---

### Task 2: Perfil y borrado de cuenta

**Files:**
- Modify: `backend/app/auth/routes.py`
- Test: `backend/tests/test_profile.py`

**Interfaces:**
- Consumes: `current_user`, `user_out`, fixtures de la tarea 1
- Produces: `PATCH /api/profile` y `DELETE /api/profile`. El borrado elimina en cascada sesiones y análisis (la FK de `analyses` llega en la tarea 5 con `ondelete="CASCADE"`).

- [x] **Step 1: Escribir las pruebas**

```python
def test_update_name_and_birth_date(logged_client):
    r = logged_client.patch("/api/profile", json={"name": " Ana María ", "birthDate": "1990-05-01"})
    assert r.status_code == 200
    assert r.json()["name"] == "Ana María" and r.json()["birthDate"] == "1990-05-01"
    assert logged_client.get("/api/profile").json()["name"] == "Ana María"

def test_email_cannot_be_changed(logged_client):
    logged_client.patch("/api/profile", json={"email": "otro@example.com"})
    assert logged_client.get("/api/profile").json()["email"] == "ana@example.com"

@pytest.mark.parametrize("body,detail", [
    ({"name": ""}, "Escribe tu nombre."),
    ({"birthDate": "2015-01-01"}, "Debes ser mayor de 18 años."),
    ({"birthDate": "2999-01-01"}, "Debes ser mayor de 18 años."),
    ({"birthDate": "31-12-1990"}, "Revisa los datos enviados."),
])
def test_invalid_profile_is_422_and_not_saved(logged_client, body, detail):
    r = logged_client.patch("/api/profile", json=body)
    assert r.status_code == 422 and r.json() == {"detail": detail}
    assert logged_client.get("/api/profile").json()["name"] == "Ana Paz"

def test_delete_account(logged_client):
    assert logged_client.delete("/api/profile").status_code == 204
    assert logged_client.get("/api/profile").status_code == 401
    r = logged_client.post("/api/auth/login", json={"email": "ana@example.com", "password": "segura123"})
    assert r.status_code == 401
```

Mover a `conftest.py` el fixture `logged_client` (cliente registrado como Ana).

- [x] **Step 2: Verificar que fallan.** Run: `uv run pytest tests/test_profile.py -q`. Expected: 405.
- [x] **Step 3: Implementar.** Mayoría de edad por fecha de calendario, con la fecha de hoy en UTC.
- [x] **Step 4: Verificar.** Run: `uv run pytest -q`. Expected: todas pasan.
- [x] **Step 5: Commit.** `git add backend && git commit -m "feat: add profile and account deletion"`

---

### Task 3: Imagen, contrato y clasificador de prueba

**Files:**
- Create: `backend/app/images/{__init__,validate}.py`, `backend/app/analysis/{__init__,contract,demo}.py`
- Test: `backend/tests/{test_images,test_contract,test_demo}.py`

**Interfaces:**
- Produces: `MAX_BYTES`, `MIN_SIDE = 512`, `MAX_PIXELS`, `ImageError(status: int, detail: str)` y `load_image(data: bytes) -> PIL.Image.Image`
- Produces: `Prediction`, `Classifier` (como en el reporte), `LABELS: dict[str, str]`, `HIGH_RISK = {"mel", "bcc", "akiec"}`, `ModelError`, `load_classifier(path: str) -> Classifier` y `run_classifier(c, image) -> Prediction` (valida y completa con 0 las etiquetas que falten)
- Produces: `DemoClassifier` con `name = "demo"` y `kind = "demo"`. Los escenarios se identifican por el SHA-256 de los píxeles RGB: `lesion-1.jpg` da bajo, `lesion-2.jpg` alto y `lesion-3.jpg` medio. Las demás imágenes reciben siete pesos derivados del hash.

- [x] **Step 1: Escribir `test_images.py`**

```python
def encode(img, fmt, **kw):
    buf = io.BytesIO(); img.save(buf, fmt, **kw); return buf.getvalue()

@pytest.mark.parametrize("fmt", ["JPEG", "PNG"])
def test_accepts_jpeg_and_png(fmt):
    assert load_image(encode(Image.new("RGB", (640, 512)), fmt)).size == (640, 512)

def test_applies_exif_orientation():
    exif = Image.Exif(); exif[0x0112] = 6
    assert load_image(encode(Image.new("RGB", (640, 512)), "JPEG", exif=exif)).size == (512, 640)

def test_transparent_png_becomes_rgb_on_white():
    img = load_image(encode(Image.new("RGBA", (512, 512), (0, 0, 0, 0)), "PNG"))
    assert img.mode == "RGB" and img.getpixel((0, 0)) == (255, 255, 255)

def test_too_small_is_422():
    with pytest.raises(ImageError) as e: load_image(encode(Image.new("RGB", (511, 800)), "PNG"))
    assert (e.value.status, e.value.detail) == (422, "La foto debe medir al menos 512 × 512 píxeles.")

@pytest.mark.parametrize("data", [b"", b"no soy una imagen", encode(Image.new("RGB", (512, 512)), "JPEG")[:100]])
def test_corrupt_is_415(data):
    with pytest.raises(ImageError) as e: load_image(data)
    assert (e.value.status, e.value.detail) == (415, "No pudimos leer la imagen. Usa una foto JPG o PNG.")

@pytest.mark.parametrize("fmt", ["GIF", "WEBP"])
def test_other_formats_are_415(fmt):
    with pytest.raises(ImageError) as e: load_image(encode(Image.new("RGB", (512, 512)), fmt))
    assert e.value.status == 415

def test_over_5_mb_is_413():
    with pytest.raises(ImageError) as e: load_image(b"x" * (MAX_BYTES + 1))
    assert (e.value.status, e.value.detail) == (413, "La foto pesa más de 5 MB.")

def test_too_many_pixels_is_413(monkeypatch):
    monkeypatch.setattr("app.images.validate.MAX_PIXELS", 512 * 512)
    with pytest.raises(ImageError) as e: load_image(encode(Image.new("RGB", (513, 512)), "PNG"))
    assert e.value.status == 413
```

- [x] **Step 2: Escribir `test_contract.py` y `test_demo.py`**

```python
class Fake:
    name, kind = "fake", "team"
    def __init__(self, out): self.out = out
    def predict(self, image):
        if isinstance(self.out, Exception): raise self.out
        return self.out

IMG = Image.new("RGB", (512, 512), (120, 80, 60))

@pytest.mark.parametrize("out", [
    None, {"nv": 1.0}, Prediction({}), Prediction({"desconocida": 1.0}),
    Prediction({"mel": float("nan"), "nv": 1.0}), Prediction({"mel": 1.4, "nv": -0.4}),
    Prediction({"mel": 0.2, "nv": 0.2}), Prediction({"nv": 1.0}, uncertainty=-1.0),
    RuntimeError("sin memoria"),
])
def test_invalid_output_raises_model_error(out):
    with pytest.raises(ModelError): run_classifier(Fake(out), IMG)

def test_missing_labels_are_zero():
    p = run_classifier(Fake(Prediction({"mel": 0.3, "nv": 0.7})), IMG)
    assert p.probabilities["bcc"] == 0.0 and set(p.probabilities) == set(LABELS)

@pytest.mark.parametrize("path", ["sin_dos_puntos", "app.no_existe:X", "app.analysis.demo:NoExiste"])
def test_bad_path_names_the_variable(path):
    with pytest.raises(ModelError, match="DERMAPREV_MODEL"): load_classifier(path)
```

```python
ASSETS = Path(__file__).parents[2] / "src" / "assets"

@pytest.mark.parametrize("name,top", [("lesion-1.jpg", "nv"), ("lesion-2.jpg", "mel"), ("lesion-3.jpg", "nv")])
def test_sample_scenarios(name, top):
    p = run_classifier(DemoClassifier(), load_image((ASSETS / name).read_bytes()))
    assert max(p.probabilities, key=p.probabilities.get) == top

def test_scenario_confidences():
    conf = lambda n: max(run_classifier(DemoClassifier(), load_image((ASSETS / n).read_bytes())).probabilities.values())
    assert conf("lesion-1.jpg") >= 0.70 and conf("lesion-3.jpg") < 0.70

def test_other_images_are_stable():
    c = DemoClassifier()
    assert run_classifier(c, IMG) == run_classifier(c, IMG)
```

Valores de los escenarios: `lesion-1` con `nv` 0,84; `lesion-2` con `mel` 0,58; `lesion-3` con `nv` 0,46. El resto de la probabilidad se reparte entre las demás clases.

- [x] **Step 3: Verificar que fallan.** Run: `uv run pytest -q`. Expected: errores de importación.
- [x] **Step 4: Implementar.** Comprobar bytes, formato y píxeles antes de decodificar del todo. `DecompressionBombError` es 413. Después, `exif_transpose`, fondo blanco para el canal alfa y comprobación de `MIN_SIDE`. Calcular los hashes de los escenarios desde los archivos una vez y fijarlos como constantes en `demo.py`.
- [x] **Step 5: Verificar.** Run: `uv run pytest -q`. Expected: todas pasan.
- [x] **Step 6: Commit.** `git add backend && git commit -m "feat: add image validation, model contract and demo classifier"`

---

### Task 4: Regla de niveles y mensajes

**Files:**
- Create: `backend/app/analysis/rules.py`, `backend/app/recommendations/{__init__,predefined}.py`
- Test: `backend/tests/test_rules.py`

**Interfaces:**
- Consumes: `Prediction`, `HIGH_RISK`, `LABELS`
- Produces: `assign_level(p: Prediction, confidence_min: float, uncertainty_max: float | None) -> tuple[Level, str, float]`, que devuelve nivel, etiqueta principal y confianza
- Produces: `recommend(level: Level) -> tuple[str, Literal["predefinida"]]` y `WARNING_TEXT: str`

- [x] **Step 1: Escribir las pruebas**

```python
P = lambda uncertainty=None, **probs: Prediction(probs, uncertainty)

@pytest.mark.parametrize("pred,level,top", [
    (P(mel=0.30, nv=0.25, bkl=0.25, df=0.20), "alto", "mel"),
    (P(akiec=0.40, nv=0.39, bkl=0.21), "alto", "akiec"),
    (P(nv=0.70, mel=0.30), "bajo", "nv"),
    (P(nv=0.69, mel=0.31), "medio", "nv"),
    (P(mel=0.5, nv=0.5), "alto", "mel"),
    (P(nv=0.9, mel=0.1, uncertainty=0.3), "bajo", "nv"),
])
def test_table_7(pred, level, top):
    assert assign_level(pred, 0.70, None)[:2] == (level, top)

def test_uncertainty_threshold_demotes_bajo():
    assert assign_level(P(nv=0.9, mel=0.1, uncertainty=0.3), 0.70, 0.2)[0] == "medio"
    assert assign_level(P(nv=0.9, mel=0.1, uncertainty=0.1), 0.70, 0.2)[0] == "bajo"
    assert assign_level(P(nv=0.9, mel=0.1), 0.70, 0.2)[0] == "bajo"

DISCLAIMER = "Esta orientación no es un diagnóstico médico y no reemplaza la evaluación de un profesional de la salud."

def test_messages_are_literal():
    assert recommend("alto") == ("Se recomienda consultar a un profesional de la salud a la brevedad. " + DISCLAIMER, "predefinida")
    assert all(recommend(l)[0].endswith(DISCLAIMER) for l in ("bajo", "medio", "alto"))
    assert "600 360 7777" in WARNING_TEXT
```

- [x] **Step 2: Verificar que fallan.** Run: `uv run pytest tests/test_rules.py -q`. Expected: error de importación.
- [x] **Step 3: Implementar** con los textos literales del reporte. Antes de comparar, redondear las probabilidades a 6 decimales. En un empate dentro de esa precisión, preferir la clase de `HIGH_RISK`.
- [x] **Step 4: Verificar.** Mismo comando. Expected: todas pasan.
- [x] **Step 5: Commit.** `git add backend && git commit -m "feat: add orientation levels and predefined messages"`

---

### Task 5: Análisis e historial

**Files:**
- Create: `backend/app/history/{__init__,models,routes}.py`, migración nueva
- Modify: `backend/app/main.py`, `backend/tests/conftest.py`
- Test: `backend/tests/test_analyses.py`

**Interfaces:**
- Consumes: todo lo anterior
- Produces: las rutas `/api/analyses` del reporte y la forma `Analysis`; `app.state.classifier` se carga en `create_app` y un `DERMAPREV_MODEL` inválido detiene el arranque
- Produces (pytest): `jpeg` (512 × 512) y `upload(client, data) -> Response`

- [x] **Step 1: Escribir las pruebas**

```python
def test_create_list_get(logged_client):
    r = upload(logged_client, (ASSETS / "lesion-2.jpg").read_bytes())
    assert r.status_code == 201
    a = r.json()
    assert a["level"] == "alto" and a["top"]["name"] == "Melanoma"
    assert a["model"] == {"name": "demo", "kind": "demo"}
    assert a["recommendation"]["source"] == "predefinida"
    assert a["warning"] == {"shownAt": None, "confirmedAt": None}
    assert logged_client.get("/api/analyses").json() == [a]
    assert logged_client.get(f"/api/analyses/{a['id']}").json() == a

def test_newest_first(logged_client, jpeg):
    ids = [upload(logged_client, jpeg).json()["id"] for _ in range(3)]
    assert [a["id"] for a in logged_client.get("/api/analyses").json()] == ids[::-1]

def test_requires_session(client, jpeg):
    assert upload(client, jpeg).status_code == 401
    assert client.get("/api/analyses").status_code == 401

def test_other_users_analysis_is_404(logged_client, jpeg):
    aid = upload(logged_client, jpeg).json()["id"]
    logged_client.post("/api/auth/logout")
    register(logged_client, email="leo@example.com")
    assert logged_client.get(f"/api/analyses/{aid}").status_code == 404
    assert logged_client.post(f"/api/analyses/{aid}/warning", json={"action": "shown"}).status_code == 404
    assert logged_client.get("/api/analyses").json() == []

def test_warning_registration(logged_client):
    alto = upload(logged_client, (ASSETS / "lesion-2.jpg").read_bytes()).json()["id"]
    bajo = upload(logged_client, (ASSETS / "lesion-1.jpg").read_bytes()).json()["id"]
    for action in ("shown", "confirmed"):
        assert logged_client.post(f"/api/analyses/{alto}/warning", json={"action": action}).status_code == 204
    w = logged_client.get(f"/api/analyses/{alto}").json()["warning"]
    assert w["shownAt"] and w["confirmedAt"]
    assert logged_client.post(f"/api/analyses/{bajo}/warning", json={"action": "shown"}).status_code == 422

def test_bad_image_is_rejected(logged_client):
    assert upload(logged_client, b"no soy una imagen").status_code == 415

def test_model_failure_is_503_and_saves_nothing(logged_client, jpeg):
    class Broken:
        name, kind = "broken", "team"
        def predict(self, image): raise RuntimeError("x")
    logged_client.app.state.classifier = Broken()
    r = upload(logged_client, jpeg)
    assert r.status_code == 503 and r.json() == {"detail": "No pudimos analizar la foto. Inténtalo de nuevo."}
    assert logged_client.get("/api/analyses").json() == []

def test_photo_never_reaches_disk(logged_client, settings, monkeypatch):
    noise = Image.frombytes("RGB", (1000, 800), os.urandom(1000 * 800 * 3))
    buf = io.BytesIO(); noise.save(buf, "PNG"); data = buf.getvalue()
    assert 1024 * 1024 < len(data) <= 5 * 1024 * 1024
    def fail(self): raise AssertionError("la foto pasó a disco")
    monkeypatch.setattr(tempfile.SpooledTemporaryFile, "rollover", fail)
    assert upload(logged_client, data).status_code == 201
    assert data[1000:1100] not in Path(settings.database_url.removeprefix("sqlite:///")).read_bytes()

def test_deleting_account_deletes_analyses(logged_client, jpeg, settings):
    upload(logged_client, jpeg)
    logged_client.delete("/api/profile")
    with Session(create_engine(settings.database_url)) as s:
        assert s.scalar(select(func.count()).select_from(AnalysisRow)) == 0
```

`warning` es 422 en nivel bajo; `confirmed` también es 422 en nivel medio.

- [x] **Step 2: Verificar que fallan.** Run: `uv run pytest tests/test_analyses.py -q`. Expected: 404.

- [x] **Step 3: Implementar.** Starlette pasa a disco las subidas mayores de 1 MB: fijar `MultiPartParser.spool_max_size` por encima de `MAX_BYTES` y confirmar el nombre del atributo en la versión instalada. Rechazar con 413, antes de leer el cuerpo, todo `Content-Length` mayor que `MAX_BYTES + 64 * 1024`. La ruta de subida es síncrona (`def`), para que la inferencia no bloquee el servidor. Ordenar por `created_at DESC` y luego `id`. Ante `ModelError`, registrar con `logging.exception` sin la foto. Crear la migración con `alembic revision --autogenerate -m "analyses"`.

- [x] **Step 4: Verificar.** Run: `uv run pytest -q`. Expected: todas pasan, incluida `test_migrations_match_models`.

- [x] **Step 5: Comprobar el arranque.**

```bash
uv run alembic upgrade head
uv run uvicorn app.main:create_app --factory --port 8000
curl -i localhost:8000/api/analyses
```

Expected: 401 en el `curl` y la documentación en `localhost:8000/docs`. Con `DERMAPREV_MODEL=mal`, el arranque falla nombrando la variable.

- [x] **Step 6: Commit.** `git add backend && git commit -m "feat: add analyses and history"`

---

### Task 6: Frontend sin Lovable: acceso y perfil

**Files:**
- Create: `src/lib/api.ts`, `src/routes/perfil.tsx`, `src/test/api.test.ts`, `src/test/registro.test.tsx`
- Modify: `vite.config.ts`, `package.json`, `src/hooks/use-auth.ts`, `src/start.ts`, `src/styles.css`, `src/routes/{__root,index,registro,chats}.tsx`, `src/components/dermaprev/{AuthLayout,ChatList}.tsx`
- Delete: lo listado en "Estructura de archivos", salvo `dermaprev-data.ts` (tarea 7)

**Interfaces:**
- Consumes: rutas de auth y perfil
- Produces: tipos `User`, `Level`, `Analysis`; `class ApiError extends Error { status: number }` (`status` 0 sin conexión)
- Produces: `api.me(): Promise<User | null>` (llama a `GET /api/profile`), `api.login`, `api.register(data)`, `api.logout`, `api.updateProfile(patch)`, `api.deleteAccount`, `api.createAnalysis(image: Blob, signal?: AbortSignal)`, `api.listAnalyses`, `api.getAnalysis(id)`, `api.reportWarning(id, action)`
- Produces: `meQuery` con clave `["me"]` y `useAuthUser(): { user: User | null; name: string }`

- [x] **Step 1: Escribir `api.test.ts`**

```ts
const reply = (status: number, body?: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })));
afterEach(() => vi.unstubAllGlobals());

it("me devuelve null con 401", async () => {
  reply(401, { detail: "x" });
  expect(await api.me()).toBeNull();
});
it("usa el detail como mensaje", async () => {
  reply(429, { detail: "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo." });
  await expect(api.login("a@b.cl", "x")).rejects.toMatchObject({ status: 429, message: "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo." });
});
it("avisa si no hay conexión", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("failed")));
  await expect(api.listAnalyses()).rejects.toMatchObject({ status: 0, message: "No pudimos conectar con el servidor." });
});
it("tolera errores que no son JSON", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 502 })));
  await expect(api.listAnalyses()).rejects.toMatchObject({ status: 502, message: "Algo salió mal. Inténtalo de nuevo." });
});
it("sube la foto en multipart", async () => {
  reply(201, { id: "1" });
  await api.createAnalysis(new Blob(["x"], { type: "image/jpeg" }));
  expect((vi.mocked(fetch).mock.calls[0]![1]!.body as FormData).get("image")).toBeInstanceOf(Blob);
});
```

- [x] **Step 2: Escribir `registro.test.tsx`.** No se envía nada sin aceptar el consentimiento y la mayoría de edad. Con contraseñas distintas aparece "Las contraseñas no coinciden." y no se llama a `api.register`. Con datos válidos se llama una vez y se navega a `/chats`.

- [x] **Step 3: Verificar que fallan.** Run: `npx vitest run src/test`. Expected: no encuentra `@/lib/api`.

- [x] **Step 4: Implementar acceso y perfil.**
  - Registro: nombre, correo, contraseña, confirmación y dos casillas: "Declaro ser mayor de 18 años" y la de consentimiento informado.
  - `/chats` conserva `ssr: false`; su `beforeLoad` usa `fetchQuery(meQuery)` y redirige a `/` si no hay usuario.
  - `/perfil` está protegida igual. Edita nombre y fecha de nacimiento, muestra el correo y tiene "Eliminar mi cuenta", con una confirmación que exige escribir `ELIMINAR`.
  - `AuthLayout` pierde Google, Apple y el divisor; su texto pasa a "Tu foto se analiza y no se guarda."
  - `ChatList` gana un enlace al perfil.

- [x] **Step 5: Sustituir la configuración de Vite**

```ts
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  server: { port: 8080, strictPort: true, proxy: { "/api": "http://127.0.0.1:8000" } },
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({ server: { entry: "server" } }),
    viteReact(),
  ],
});
```

- [x] **Step 6: Limpiar dependencias.**

```bash
npm uninstall @lovable.dev/cloud-auth-js @lovable.dev/vite-tanstack-config @supabase/supabase-js drizzle-kit drizzle-orm postgres nitro
npm install @fontsource/figtree @fontsource/instrument-serif
```

Importar las fuentes desde `styles.css` y quitar Google Fonts de `__root.tsx`. Borrar los archivos y versionar `package-lock.json`. En `start.ts`, quitar solo `attachSupabaseAuth`. En `__root.tsx`, quitar `reportLovableError` y el listener de Supabase.

- [x] **Step 7: Verificar**

```bash
npm run build && npx tsc --noEmit && npm test && npm run lint
git grep -niE "lovable|supabase|gpteng" -- . ':!docs' ':!README.md' ':!AGENTS.md' ':!package-lock.json'
```

Expected: todo pasa y la búsqueda no encuentra nada. Si `lint` ya fallaba en `main`, no debe añadir errores. Renombrar las variables `LOVABLE_*` de `src/lib/error-capture.ts`.

- [x] **Step 8: Probar en navegador:** registro, recarga con la sesión activa, perfil, borrado de cuenta y `/chats` sin sesión.

- [x] **Step 9: Commit.** `git rm --cached -q .env 2>/dev/null; git add -A && git commit -m "feat: replace Lovable and Supabase with local API"`

---

### Task 7: Nuevo análisis, aviso e historial

**Files:**
- Create: `src/lib/image.ts`, `src/components/dermaprev/{ConsultWarning,ResultCard}.tsx`, `src/test/{image,nuevo-analisis}.test.ts(x)`
- Modify: `src/routes/{chats.nuevo,chats.$chatId,chats.index,__root}.tsx`, `src/components/dermaprev/{ChatList,ChatThread,RiskBadge}.tsx`
- Delete: `src/lib/dermaprev-data.ts`

**Interfaces:**
- Consumes: `api`, `ApiError` y los tipos de la tarea 6
- Produces: `prepareImage(file: File): Promise<Blob>`, que lanza `Error` con el mensaje de la tabla de abajo
- Produces: `LEVEL_LABEL: Record<Level, string>` (Riesgo bajo, Riesgo medio, Riesgo alto), `SAMPLES` (las tres fotos de ejemplo) y `ConsultWarning({ analysis, onConfirm })`
- Produces: `NewAnalysis` exportado desde `chats.nuevo.tsx`; consultas `["analyses"]` y `["analyses", id]`

| Caso | Mensaje |
|---|---|
| No es JPG ni PNG | Usa una foto JPG o PNG. |
| Menos de 512 px por lado | La foto debe medir al menos 512 × 512 píxeles. Acércate un poco más. |
| No se puede leer | No pudimos leer la imagen. Prueba con otra foto. |

- [x] **Step 1: Escribir `image.test.ts`** con `createImageBitmap` y `OffscreenCanvas` simulados. Comprobar:
  - Un PNG de 600 × 600 y 1 MB se devuelve sin cambios.
  - Un JPEG de 4000 × 3000 y 6 MB sale como JPEG de 2048 × 1536.
  - Un JPEG de 500 × 900 da el mensaje de tamaño mínimo.
  - Un PDF da "Usa una foto JPG o PNG."

- [x] **Step 2: Escribir `nuevo-analisis.test.tsx`**, con `api` simulada y un router en memoria:
  - **Una sola vez:** dos clics seguidos en "Usar foto" llaman 1 vez a `createAnalysis`.
  - **Aviso alto:** con un análisis `alto` aparece el aviso rojo con "600 360 7777". El resultado no se ve hasta pulsar "Entendido", y se llama a `reportWarning` con `shown` y después `confirmed`.
  - **Aviso medio:** aviso amarillo sobre el resultado, `reportWarning(id, "shown")` y sin "Entendido".
  - **Nivel bajo:** sin aviso y sin llamada a `reportWarning`.
  - **Marca del clasificador:** con `kind: "demo"` aparece "Clasificador de prueba: resultado simulado"; con `"provisional"`, "Modelo público provisional, no entrenado por el equipo".
  - **Reintento:** un rechazo 503 muestra su mensaje y "Reintentar"; dos clics seguidos hacen 1 llamada más con el mismo `Blob`.
  - **Tiempo agotado:** con temporizadores falsos, una promesa sin respuesta muestra a los 20 s "El análisis tardó demasiado. Inténtalo de nuevo." y aborta la petición.
  - **Sesión caducada:** un 401 muestra "Tu sesión caducó. Inicia sesión de nuevo." con enlace a `/` y sin "Reintentar".

- [x] **Step 3: Verificar que fallan.** Run: `npx vitest run src/test`. Expected: FAIL.

- [x] **Step 4: Implementar el flujo.** Panel de subida (se conservan los consejos), con tres botones de ejemplo: "Ejemplo: riesgo bajo / medio / alto". Después, vista previa con "Usar foto" y "Elegir otra", envío con barra de progreso, aviso y resultado. Usar `accept="image/jpeg,image/png"`. Bloquear el doble envío con un `useRef` y abortar con `AbortController`. Liberar las URL de objeto al desmontar. Al terminar, invalidar `["analyses"]`.

- [x] **Step 5: Implementar resultado e historial.**
  - `ResultCard`: nivel con ícono y texto (no solo color), categoría, confianza en porcentaje, barras de probabilidad, recomendación y marca del clasificador.
  - `ChatList`: lee `listAnalyses`, con estados de carga, error y vacío ("Aún no tienes análisis."). Conserva la búsqueda por categoría y los grupos "Recientes" y "Anteriores". Muestra un ícono en lugar de la foto.
  - `chats.$chatId`: muestra el análisis guardado; si el nivel es alto y nunca se confirmó, vuelve a pedir "Entendido".
  - Aviso fijo del reporte en `__root.tsx`, sin romper `h-dvh`.
  - `chats.index.tsx`: los pasos pasan a ser foto, revisión, orientación e historial.

- [x] **Step 6: Verificar.**

```bash
npm run build && npx tsc --noEmit && npm test && npm run lint
git grep -nE "ABCDE|moderado|dermaprev-data|Compartir con médico|se cifran|QUESTIONS" src
```

Expected: todo pasa y la búsqueda no encuentra nada.

- [x] **Step 7: Probar en navegador** a 390 px y a 1280 px: los tres ejemplos, una foto propia, una foto pequeña, recarga del historial, API apagada con "Reintentar" tras encenderla y un análisis en 5 toques o menos desde `/chats`.

- [x] **Step 8: Commit.** `git add -A && git commit -m "feat: connect analysis flow to backend"`

---

### Task 8 (opcional): Modelo público provisional

Hacerla solo si el modelo del equipo no llegará a tiempo para la demo.

**Files:**
- Create: `backend/app/analysis/pretrained.py`, `backend/tests/test_pretrained.py`, `backend/MODEL_CARD_PROVISIONAL.md`
- Modify: `backend/pyproject.toml` (grupo opcional `ml`: `torch`, `timm`, `huggingface-hub`, `safetensors`)

**Interfaces:**
- Consumes: `Classifier`, `Prediction`, `run_classifier`, `LABELS`
- Produces: `PretrainedClassifier` con `kind = "provisional"`; pesos en `backend/weights/provisional/`, con su hash SHA-256 en el código

- [ ] **Step 1: Elegir el modelo (manual).** Comparar [kokulan123/skin-lesion-classifier](https://huggingface.co/kokulan123/skin-lesion-classifier) y [brolaja/ham1000efficientnet2](https://huggingface.co/brolaja/ham1000efficientnet2). Para cada uno, verificar en la ficha licencia, clases, orden de salida y preprocesado. Descartar el que no permita uso académico. Anotar la decisión en `MODEL_CARD_PROVISIONAL.md`: origen, licencia, métricas declaradas y la limitación de las imágenes dermatoscópicas.
- [ ] **Step 2: Escribir la prueba de contrato.** Se omite si faltan los pesos. Con imágenes de 512 × 512, 3000 × 2000 y 600 × 4000 debe cumplirse `kind == "provisional"`, el contrato y que el resultado se repita con la misma imagen.
- [ ] **Step 3: Verificar que falla.** Run: `uv run --group ml pytest tests/test_pretrained.py -q`. Expected: no existe el módulo.
- [ ] **Step 4: Implementar.** Comprobar el hash antes de cargar, aplicar el preprocesado de la ficha, usar `torch.inference_mode()` y llevar las etiquetas del modelo a las de `LABELS`. La descarga va en un script `scripts/download_provisional.py`, no en el arranque.
- [ ] **Step 5: Verificar.** Mismo comando, con todo en verde. Probar con las tres fotos de ejemplo y anotar sus resultados en la ficha.
- [ ] **Step 6: Commit.** `git add backend && git commit -m "feat: add provisional public classifier"`. Comprobar antes que los pesos no están incluidos.

---

### Task 9: Modelo del equipo

**Files:**
- Create: `backend/app/analysis/team.py`, `backend/tests/test_team_model.py`, `backend/MODEL_CARD.md`

**Interfaces:**
- Consumes: `Classifier`, `Prediction`, `run_classifier`, `LABELS`
- Produces: `TeamClassifier` con `kind = "team"` y `name` con la versión

- [ ] **Step 1: Confirmar con quien entrena el modelo:** etiquetas, preprocesado, versión de Python, si entrega `uncertainty` con su umbral y cinco imágenes con sus salidas de referencia.
- [ ] **Step 2: Escribir la prueba de contrato**, igual a la de la tarea 8 pero con `kind == "team"`. Añadir una prueba que compare las cinco imágenes con sus referencias (diferencia máxima de 0,01 por etiqueta).
- [ ] **Step 3: Verificar que falla.** Run: `uv run --group ml pytest tests/test_team_model.py -q`. Expected: no existe el módulo.
- [ ] **Step 4: Implementar** con safetensors y hash verificado. Si el modelo entrega incertidumbre, documentar el valor de `DERMAPREV_UNCERTAINTY_MAX`.
- [ ] **Step 5: Verificar.** Mismo comando, con todo en verde. Completar `MODEL_CARD.md` con datos, métricas (sensibilidad en las clases de nivel alto según RF-07) y limitaciones.
- [ ] **Step 6: Commit.** `git add backend && git commit -m "feat: integrate team classifier"`

---

### Task 10: Documentación y ensayo

**Files:**
- Modify: `README.md`, `AGENTS.md`
- Create: `backend/README.md`

- [x] **Step 1: Escribir los README** (RNF-10). El raíz explica propósito, requisitos (Node y uv), variables, cómo cambiar de clasificador y el arranque:

```bash
cd backend && uv sync && uv run alembic upgrade head && uv run uvicorn app.main:create_app --factory --port 8000
npm ci && npm run dev    # en otra terminal; abrir http://localhost:8080
```

El del backend describe los cinco módulos, la API (con enlace a `/docs`) y el contrato del modelo.

- [x] **Step 2: Actualizar `AGENTS.md`:** quitar Lovable, conservar la regla de `/chats` y añadir que las fotos no se guardan y que la regla de niveles vive en `app/analysis/rules.py`.
- [x] **Step 3: Probar desde un clon limpio** siguiendo solo los README, como un integrante que no participó (criterio de RNF-10). Repetir sin internet.
- [x] **Step 4: Commit.** `git add README.md AGENTS.md backend/README.md && git commit -m "docs: document local demo"`
- [x] **Step 5 (manual):** confirmar que nadie usa la versión publicada en Lovable, desconectar Lovable de GitHub y después fusionar la rama en `main`.
- [ ] **Step 6: Ensayar la demo:** registro con consentimiento, los tres ejemplos con sus avisos, una foto propia, el historial tras recargar, el perfil y un fallo con "Reintentar". Llevar impresa la tabla de cumplimiento del reporte.

## Criterios de aceptación

- [x] El flujo CU-04 completo funciona en un clon limpio siguiendo el README y sin internet.
- [x] Los tres niveles y sus avisos se pueden mostrar con las fotos de ejemplo.
- [x] La pantalla siempre identifica el tipo de clasificador.
- [x] Ninguna foto queda en disco ni en la base.
- [x] Un fallo del clasificador nunca produce un resultado.
- [x] No quedan dependencias de Lovable ni de Supabase.
- [x] Pasan las pruebas del backend y del frontend.
