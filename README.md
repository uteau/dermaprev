# DermaPrev

Demo académica (Electivo II, UVM) de una web que entrega una **orientación
preliminar** sobre una lesión de piel a partir de una foto. **No es un
diagnóstico médico.**

La demo cubre el flujo "Realizar análisis de lesión" (CU-04) del informe:

1. Registro con consentimiento informado, o inicio de sesión.
2. Foto de la cámara, de la galería o de ejemplo, con vista previa.
3. Nivel de orientación (bajo, medio o alto) con recomendación y, en medio y
   alto, un aviso destacado.
4. Historial de análisis y perfil, con borrado de cuenta.

Las fotos se analizan en memoria y **no se guardan**.

> **El análisis todavía es simulado.** El único clasificador incluido es uno de
> prueba, y la pantalla lo indica: "Clasificador de prueba: resultado simulado".

## Requisitos

- [Node.js](https://nodejs.org) 22.12 o superior (incluye npm).
- [uv](https://docs.astral.sh/uv/getting-started/installation/). uv descarga
  Python 3.12 si no lo tienes.
- Los puertos 8000 y 8080 libres.
- Internet para la primera instalación. Después la demo funciona sin conexión.

## Arranque

Desde la raíz del repositorio, en una terminal, el backend:

```bash
cp .env.example .env
cd backend && uv sync && uv run alembic upgrade head && uv run uvicorn app.main:create_app --factory --port 8000
```

En otra terminal, también desde la raíz, el frontend:

```bash
npm ci && npm run dev
```

Abre <http://localhost:8080>. Para detener cada proceso, pulsa `Ctrl+C`.

## Recorrido de la demo

1. **Crear cuenta** con datos ficticios. La contraseña necesita 8 caracteres o
   más, con letras y números.
2. **Nuevo análisis** y elige una foto de ejemplo. Con el clasificador de prueba,
   cada una da siempre el nivel que dice su botón.
3. **Usar foto**. En nivel alto, pulsa **Entendido** para ver el resultado.
4. Repite con una foto propia (JPG o PNG, mínimo 512 × 512 píxeles).
5. Recarga la página: el historial se mantiene.
6. Entra en **Mi perfil** para editar tus datos o eliminar la cuenta.
7. Para mostrar un fallo: elige una foto, detén el backend y pulsa **Usar
   foto**. Vuelve a arrancarlo y pulsa **Reintentar**.

## Variables de entorno

Todas son del backend y tienen un valor por defecto. Para cambiarlas, copia
[.env.example](.env.example) a `.env` en la raíz del repositorio y edita la copia.
El backend la carga al arrancar y al migrar.

| Variable | Por defecto | Para qué sirve |
|---|---|---|
| `DATABASE_URL` | `sqlite:///<repositorio>/backend/data/dermaprev.db` | Base de datos |
| `DERMAPREV_MODEL` | `app.analysis.demo:DemoClassifier` | Clasificador, como `módulo:Clase` |
| `DERMAPREV_CONFIDENCE_MIN` | `0.70` | Confianza mínima para el nivel bajo |
| `DERMAPREV_UNCERTAINTY_MAX` | sin definir | Incertidumbre máxima para el nivel bajo, si el modelo la entrega |

El clasificador entrenado (`app.analysis.timm_classifier:TimmClassifier`, `kind = "team"`) usa además:

| Variable | Por defecto | Para qué sirve |
|---|---|---|
| `DERMAPREV_WEIGHTS` | `ml/experiments/exp_ce_sampler/best.pt` | Checkpoint `.pt` del modelo |
| `DERMAPREV_THRESHOLDS` | junto a los pesos | `thresholds.json` con los umbrales clínicos ajustados en validación |
| `DERMAPREV_DEVICE` | `cpu` | `cpu` o `cuda` para la inferencia |
| `DERMAPREV_MC_PASSES` | `20` | Pasadas de MC-Dropout para estimar la incertidumbre (`0` la desactiva) |

Este clasificador requiere `torch` y `timm` en el entorno del backend. Si faltan o
no encuentra los pesos, el arranque falla con un `ModelError` que nombra la variable.
Los umbrales calibrados hacen que una clase de riesgo escale a nivel **alto** aunque
no sea la de mayor probabilidad (regla de sensibilidad alta del screening).

## Cambiar de clasificador

1. Escribe una clase que cumpla el
   [contrato del modelo](backend/README.md#contrato-del-modelo).
2. Apunta `DERMAPREV_MODEL` a ella en `.env`, por ejemplo
   `DERMAPREV_MODEL=app.analysis.mi_modelo:MiClasificador`.
3. Reinicia el backend. Si el valor no sirve, el arranque falla y el error nombra
   la variable.

La pantalla identifica el tipo de clasificador de cada análisis. Los análisis
anteriores conservan el suyo.

## Datos

Las cuentas y los análisis están en `backend/data/dermaprev.db`, que no se
versiona. Para respaldarlos, copia ese archivo. Para empezar de cero, detén el
backend, bórralo y repite el arranque.

## Pruebas

```bash
cd backend && uv run pytest -q
```

Desde la raíz, para el frontend:

```bash
npm test
npm run lint
npm run build && npx tsc --noEmit
```

## Estructura

| Carpeta | Contenido |
|---|---|
| [backend/](backend/README.md) | API FastAPI: cuentas, validación de la foto, análisis, recomendaciones e historial |
| `src/` | Web adaptada a móvil (React, TanStack Start, Tailwind). Habla con la API por el proxy `/api` de Vite |

## Límites de la demo

Está pensada para un solo computador, con cuentas ficticias: usa HTTP local sin
TLS, la base no está cifrada y no hay recuperación de contraseña, app Android ni
despliegue. Antes de publicarla harían falta HTTPS, cookie `Secure`, cifrado en
reposo y respaldos.

## Si algo falla

| Síntoma | Qué revisar |
|---|---|
| El frontend no arranca porque el puerto 8080 está en uso | Cierra el otro proceso; el puerto es fijo |
| El backend no arranca y nombra `DERMAPREV_MODEL` | Comenta la línea en `.env` y ejecuta `unset DERMAPREV_MODEL` para volver al clasificador de prueba |
| La web muestra "Algo salió mal. Inténtalo de nuevo." | Que el backend siga en marcha en el puerto 8000 |
| "Demasiados intentos" al iniciar sesión | Espera 15 minutos o usa otra cuenta |
