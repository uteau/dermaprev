# DermaPrev: reporte del MVP para la demo

Fecha: 2026-11-29
Estado: propuesta, pendiente de aprobación
Base: [Informe de Formulación](Informe_Formulacion%20-%20Electivo%20II.docx) (Electivo II, UVM)
Plan de trabajo: [plan.md](plan.md)

## Resumen

La demo implementa el flujo principal del Informe de Formulación (CU-04,
"Realizar análisis de lesión"):

1. El usuario se registra o inicia sesión.
2. Toma o elige una foto y la valida.
3. El backend la clasifica y asigna un nivel de orientación con la regla de la
   Tabla 7.
4. El usuario recibe una recomendación en lenguaje simple y, si corresponde, un
   aviso destacado.
5. El análisis queda en su historial.

Respecto del informe, el alcance se reduce en tres puntos:

- **Las fotos no se guardan.** Se analizan en memoria y se descartan, para
  minimizar los datos de salud almacenados.
- **La recomendación es un mensaje predefinido por nivel**, que es el respaldo
  que el propio informe define para RF-08. El LLM queda preparado como módulo
  intercambiable, pero no se conecta.
- **Es una web adaptada a móvil, ejecutada en local.** No incluye app Android
  ni despliegue.

Mientras el modelo del equipo no esté listo, el análisis lo hace un
clasificador sustituto, siempre identificado en pantalla (ver
[Análisis mientras no hay modelo](#análisis-mientras-no-hay-modelo)).

## Objetivo

Mostrar al docente, en un solo computador, el flujo completo del informe:
registro con consentimiento, análisis de una foto, los tres niveles de
orientación con su aviso, historial y perfil. Debe quedar claro qué se
implementó, qué se simplificó y qué queda para etapas siguientes.

La demo fracasaría, aunque funcionara, si presentara un resultado del
clasificador sustituto como si viniera del modelo del equipo, o si sugiriera
un diagnóstico médico.

## Cumplimiento de requerimientos

| Req. | Estado en la demo | Detalle |
|---|---|---|
| RF-01 Cámara | Simplificado | La cámara se abre desde el navegador del celular (`capture`); no hay app Android |
| RF-02 Galería | Incluido | Selector de archivos o arrastrar la imagen |
| RF-03 Validación | Incluido | JPG/PNG, mínimo 512 × 512; si supera 5 MB se reduce a 2.048 px en el navegador; el servidor vuelve a validar |
| RF-04 Envío seguro | Simplificado | Indicador de progreso, reintento sin perder la foto y límite de 20 s; HTTP local, sin TLS |
| RF-05 Registro y sesión | Incluido | Consentimiento, mayoría de edad, contraseña con letras y números, Argon2, mensaje genérico y bloqueo de 15 min tras 5 intentos |
| RF-06 Perfil | Incluido | Nombre y fecha de nacimiento editables; correo solo lectura |
| RF-07 Clasificación | Incluido | Contrato con el modelo y regla de la Tabla 7; clasificador sustituto mientras no exista el modelo |
| RF-08 Recomendación | Simplificado | Mensaje predefinido por nivel; LLM pospuesto |
| RF-09 Historial | Simplificado | Guarda resultado y recomendación; **sin foto ni miniatura** |
| RF-10 Aviso destacado | Incluido | Amarillo o rojo, con ícono y texto, "Entendido" obligatorio en rojo, Salud Responde y registro de visualización y confirmación |
| RNF-01 Tiempo | Incluido | Límite de 20 s en el cliente; sin medición del percentil 95 |
| RNF-02 Concurrencia | Pospuesto | Sin prueba de carga |
| RNF-03 Autenticación | Incluido | Todos los servicios exigen sesión; 401 sin ella y 404 con datos de otro usuario; expira tras 60 min de inactividad |
| RNF-04 Lenguaje simple | Simplificado | Mensajes del informe; sin medición INFLESZ |
| RNF-05 Backend modular | Incluido | Cinco módulos: autenticación, imágenes, análisis, recomendaciones e historial |
| RNF-06 Android | Simplificado | Web adaptada a móvil, probada en Chrome y Firefox |
| RNF-07 Protección de datos | Simplificado | Fotos no almacenadas, consentimiento, borrado de cuenta; sin cifrado en reposo ni TLS |
| RNF-08 Interfaz sencilla | Incluido | Análisis en 5 toques o menos; sin prueba SUS |
| RNF-09 Respaldo | Pospuesto | La base es un archivo; se puede copiar a mano |
| RNF-10 Documentación | Incluido | OpenAPI automático en `/docs`, README por módulo y ficha del modelo cuando exista |

## Cambios respecto al informe

| Tema | Informe | Demo | Motivo |
|---|---|---|---|
| Fotos | Almacenamiento cifrado S3/MinIO | No se guardan | Minimización de datos; menos infraestructura |
| LLM | Proveedor externo con respaldo predefinido | Solo el respaldo | Sin dependencia de una clave ni de internet |
| Frontend | Ionic + Capacitor | React y TanStack Start existentes | El diseño ya está construido; Capacitor puede envolverlo después |
| Base de datos | PostgreSQL + SQLAlchemy + Alembic | SQLite + SQLAlchemy + Alembic | Sin servidor de base de datos; pasar a PostgreSQL es cambiar `DATABASE_URL` |
| Sesión | JWT | Token de sesión en cookie `HttpOnly` | Más seguro en web; JWT se justifica con la app Android |
| Despliegue | Docker y PaaS o Google Cloud | Local | Demo en un computador |
| Preguntas del prototipo | No existen | Se eliminan | Fuera del informe y añaden pasos (RNF-08) |

## Arquitectura

```
Navegador (web adaptada a móvil)
   │  http://localhost:8080
   ▼
Vite + TanStack Start ── /api/* (proxy) ──► FastAPI 127.0.0.1:8000
                                              ├─ auth            cuentas, sesiones, perfil
                                              ├─ images          validación en memoria
                                              ├─ analysis        clasificador + regla Tabla 7
                                              ├─ recommendations mensaje por nivel (LLM futuro)
                                              ├─ history         análisis del usuario
                                              └─ SQLite vía SQLAlchemy
```

El proxy da un único origen: la cookie de sesión funciona sin CORS.

### Recorrido de un análisis

1. "Nuevo análisis": cámara o galería, con los consejos de foto actuales.
2. El navegador valida y, si hace falta, reduce la imagen. Muestra la vista
   previa con "Usar foto" y "Elegir otra".
3. Al confirmar, envía la foto y muestra el progreso.
4. El backend vuelve a validar, clasifica, aplica la regla, elige la
   recomendación y guarda el análisis sin la foto.
5. Si el nivel es medio o alto, el aviso aparece primero. En nivel alto hay que
   pulsar "Entendido" para ver el resultado.
6. El resultado muestra nivel, categoría más probable, confianza,
   probabilidades, recomendación y el tipo de clasificador.

Si falla la conexión, el modelo o se superan 20 s, se muestra el error con
"Reintentar" y la foto sigue en pantalla. No se guarda nada.

## Análisis mientras no hay modelo

Todos los clasificadores cumplen el mismo contrato, así que cambiar de uno a
otro es solo cambiar `DERMAPREV_MODEL`. La pantalla siempre dice cuál se usó.

| Etapa | Clasificador | Qué muestra | Marca en pantalla |
|---|---|---|---|
| 1. Ya | `DemoClassifier` | Las tres fotos de ejemplo dan siempre bajo, medio y alto; otras fotos, un resultado estable calculado a partir de la imagen | "Clasificador de prueba: resultado simulado" |
| 2. Opcional | `PretrainedClassifier` | Un modelo público entrenado con HAM10000 | "Modelo público provisional, no entrenado por el equipo" |
| 3. Final | `TeamClassifier` | El modelo del equipo | "Modelo DermaPrev v…" |

**Etapa 1** permite ensayar ya todo el flujo, incluidos los tres avisos, sin
depender del azar.

**Etapa 2** muestra un análisis real de imágenes antes de que el modelo propio
esté listo. Hay modelos públicos con las siete clases de HAM10000. Uno es
[kokulan123/skin-lesion-classifier](https://huggingface.co/kokulan123/skin-lesion-classifier),
una EfficientNet-B2 cargable con timm, con un 85,9 % de exactitud declarado por
su autor. Otro es
[brolaja/ham1000efficientnet2](https://huggingface.co/brolaja/ham1000efficientnet2),
una EfficientNetV2-S con torchvision. Antes de usarlos hay que verificar tres
cosas:

- La licencia. HAM10000 se publica para uso no comercial.
- Que las clases y el preprocesado coincidan con el contrato.
- Su limitación principal: se entrenaron con imágenes **dermatoscópicas**, no
  con fotos de celular, así que con fotos caseras pueden fallar mucho. El
  informe ya advierte este riesgo (Adamson & Smith, 2018).

Las cifras de los modelos públicos son de sus autores; el equipo no las ha
verificado.

**Etapa 3** reemplaza al anterior cuando el compañero entregue el modelo y pase
la prueba de contrato.

## Contrato con el modelo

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

- La imagen llega en RGB, con la orientación corregida y con al menos
  512 × 512 píxeles. Redimensionar y normalizar le toca al modelo.
- La clase se crea sin argumentos y carga los pesos una vez al arrancar, en
  safetensors con hash verificado, como pide la Tabla 32.
- Se activa con `DERMAPREV_MODEL=módulo:Clase`. Por defecto se usa
  `app.analysis.demo:DemoClassifier`.
- Grad-CAM queda fuera de la demo; el informe lo prevé sobre todo para revisión
  interna.

### Etiquetas (HAM10000, Tabla 7)

| Etiqueta | Nombre en pantalla | Grupo |
|---|---|---|
| `mel` | Melanoma | Potencialmente maligna |
| `bcc` | Carcinoma basocelular | Potencialmente maligna |
| `akiec` | Queratosis actínica o carcinoma intraepitelial | Premaligna |
| `nv` | Lunar (nevus) | Benigna |
| `bkl` | Queratosis benigna | Benigna |
| `df` | Dermatofibroma | Benigna |
| `vasc` | Lesión vascular | Benigna |

## Regla de niveles (Tabla 7 del informe)

La categoría más probable es la de mayor probabilidad. Si hay empate, gana la
potencialmente maligna o premaligna, por ser el criterio más conservador.

| Nivel | Condición, en este orden | Aviso |
|---|---|---|
| Alto (rojo) | La categoría más probable es `mel`, `bcc` o `akiec` | Rojo, con "Entendido" obligatorio |
| Bajo (verde) | Categoría benigna, confianza ≥ 0,70 e incertidumbre ≤ `DERMAPREV_UNCERTAINTY_MAX` (si el modelo la entrega y el umbral está definido) | No |
| Medio (amarillo) | Resto | Amarillo |

El umbral de 0,70 se configura con `DERMAPREV_CONFIDENCE_MIN`. El de
incertidumbre aplica la propuesta de la sección 7.2 del informe y no se usa
hasta que el equipo lo defina.

### Mensajes predefinidos (RF-08)

| Nivel | Mensaje |
|---|---|
| Bajo | No se observan señales de alerta en la imagen. Mantén el autoexamen y consulta si la lesión cambia de tamaño, forma o color, sangra o pica. |
| Medio | El análisis no es concluyente. Se recomienda consultar a un profesional de la salud para una evaluación. |
| Alto | Se recomienda consultar a un profesional de la salud a la brevedad. |

Todos los niveles terminan con: "Esta orientación no es un diagnóstico médico y
no reemplaza la evaluación de un profesional de la salud."

En nivel medio y alto, el aviso añade: "Acude a tu centro de salud (CESFAM o
consulta médica). Si tienes dudas, llama a Salud Responde: 600 360 7777."

El módulo de recomendaciones expone `recommend(level, result) -> (texto,
fuente)` con `fuente = "predefinida"`. Un LLM futuro implementaría la misma
función con `fuente = "llm"`, sin tocar los demás módulos (RNF-05).

## API

| Método y ruta | Entrada | Respuesta | Errores |
|---|---|---|---|
| `POST /api/auth/register` | `{name, email, password, passwordConfirm, isAdult, consent}` | `201 User` + cookie | 409, 422 |
| `POST /api/auth/login` | `{email, password}` | `200 User` + cookie | 401, 429 |
| `POST /api/auth/logout` | | `204` | |
| `GET /api/profile` | | `200 User` | 401 |
| `PATCH /api/profile` | `{name?, birthDate?}` | `200 User` | 401, 422 |
| `DELETE /api/profile` | | `204`, borra cuenta y análisis | 401 |
| `POST /api/analyses` | multipart `image` | `201 Analysis` | 401, 413, 415, 422, 503 |
| `GET /api/analyses` | | `200 Analysis[]`, recientes primero | 401 |
| `GET /api/analyses/{id}` | | `200 Analysis` | 401, 404 |
| `POST /api/analyses/{id}/warning` | `{action: "shown" \| "confirmed"}` | `204` | 401, 404, 422 |

```ts
type User = { id: string; name: string; email: string; birthDate: string | null };
type Level = "bajo" | "medio" | "alto";
type Analysis = {
  id: string;
  createdAt: string; // ISO 8601 UTC
  level: Level;
  top: { label: string; name: string; confidence: number };
  probabilities: { label: string; name: string; probability: number }[]; // de mayor a menor
  uncertainty: number | null;
  recommendation: { text: string; source: "predefinida" | "llm" };
  model: { name: string; kind: "demo" | "provisional" | "team" };
  warning: { shownAt: string | null; confirmedAt: string | null };
};
```

Los errores usan `{"detail": "..."}` con un texto en español para mostrar.
`confirmed` solo se admite en nivel alto (422 en otro caso).

## Datos

| Tabla | Columnas |
|---|---|
| `users` | `id`, `email` (único, en minúsculas), `name`, `password_hash`, `birth_date`, `consent_at`, `failed_logins`, `locked_until`, `created_at` |
| `sessions` | `token_hash`, `user_id`, `last_seen_at` |
| `analyses` | `id`, `user_id`, `created_at`, `level`, `top_label`, `confidence`, `uncertainty`, `probabilities` (JSON), `recommendation`, `recommendation_source`, `model_name`, `model_kind`, `warning_shown_at`, `warning_confirmed_at` |

Es la Tabla 33 del informe sin la referencia a la foto. SQLAlchemy define las
tablas y Alembic versiona el esquema.

## Privacidad y seguridad

- La foto se procesa en memoria; no se escribe en disco, base de datos ni
  registros.
- Argon2 para contraseñas. La sesión guarda solo el hash del token y expira
  tras 60 minutos sin actividad.
- Consentimiento y mayoría de edad obligatorios; se guarda la fecha del
  consentimiento.
- El usuario puede borrar su cuenta, con efecto inmediato sobre la base.
- Los resultados son datos de salud: el archivo SQLite no se versiona y la demo
  usa cuentas ficticias.
- Para publicar haría falta HTTPS, cookie `Secure`, cifrado en reposo y
  respaldos (RNF-04, RNF-07, RNF-09).

## Cambios visibles en la interfaz

- Se quitan Google y Apple, la recuperación de contraseña, notificaciones,
  recordatorios, filtros por estado, las cuatro preguntas, el chat libre, los
  criterios ABCDE, "Compartir con médico", "Buscar dermatólogo" y "Descargar
  informe".
- "Nueva consulta" pasa a llamarse "Nuevo análisis", con vista previa y
  confirmación.
- El historial muestra fecha, nivel, categoría y recomendación, con un ícono en
  lugar de la foto.
- Se añaden el registro con consentimiento y mayoría de edad, el perfil y el
  borrado de cuenta.
- "Tus imágenes se cifran…" pasa a "Tu foto se analiza y no se guarda."
- Aviso fijo: "Demo académica. No es un diagnóstico médico."
- El nivel "moderado" pasa a llamarse "medio", como en el informe.

## Riesgos

| Riesgo | Respuesta |
|---|---|
| El modelo del equipo no llega a tiempo | La etapa 1 cubre el flujo; la etapa 2, un análisis real identificado como provisional |
| El modelo público no sirve con fotos de celular | Mostrarlo con las fotos de ejemplo y declarar la limitación |
| Cambian las etiquetas del modelo | Prueba de contrato antes de activarlo |
| El modelo exige otra versión de Python | Backend fijado en Python 3.12 |
| No hay internet en la demo | Fuentes incluidas en el proyecto; sin LLM |
| Lovable sincroniza un cambio a medias | Trabajar en la rama `demo-sin-lovable` y desconectar Lovable antes de fusionar |

## Decisiones pendientes

| Pregunta | Responsable | Supuesto mientras tanto |
|---|---|---|
| ¿El modelo usa las siete etiquetas de HAM10000? | Equipo del modelo | Sí |
| ¿Entregará incertidumbre y con qué umbral? | Equipo del modelo | No se entrega |
| ¿Se usa un modelo público provisional? | Equipo | Solo si llega a tiempo y su licencia lo permite |
| ¿Se valida con el docente la tabla de cumplimiento? | Equipo | Se presenta junto con la demo |
