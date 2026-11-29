"""Rechaza cuerpos demasiado grandes en la subida de fotos, antes de leerlos o mientras llegan."""

import json

TOO_LARGE = json.dumps({"detail": "La foto pesa más de 5 MB."}, ensure_ascii=False).encode()


class UploadLimit:
    """Middleware ASGI: 413 si `Content-Length` o los bytes recibidos superan `max_body`.

    Sin `Content-Length` (envío por partes) se cuentan los bytes al llegar. Al pasar el
    límite se responde 413, la app ve una desconexión y lo que intente enviar se descarta.
    """

    def __init__(self, app, path: str, max_body: int):
        self.app, self.path, self.max_body = app, path, max_body

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST" or scope["path"] != self.path:
            return await self.app(scope, receive, send)

        length = dict(scope["headers"]).get(b"content-length")
        if length is not None and (not length.isdigit() or int(length) > self.max_body):
            return await _reject(send)

        received = 0
        started = rejected = False

        async def limited_receive():
            nonlocal received, rejected
            if rejected:
                return {"type": "http.disconnect"}
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_body:
                    rejected = True
                    if not started:
                        await _reject(send)
                    return {"type": "http.disconnect"}
            return message

        async def guarded_send(message):
            nonlocal started
            if rejected:
                return
            started = started or message["type"] == "http.response.start"
            await send(message)

        await self.app(scope, limited_receive, guarded_send)


async def _reject(send):
    await send({"type": "http.response.start", "status": 413,
                "headers": [(b"content-type", b"application/json"),
                            (b"content-length", str(len(TOO_LARGE)).encode())]})
    await send({"type": "http.response.body", "body": TOO_LARGE})
