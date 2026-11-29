## Project rules
- Accounts and analyses live in the local FastAPI backend (`backend/`, see its README); the frontend reaches it through the Vite `/api` proxy (`src/lib/api.ts`). `/chats` and `/perfil` are gated in their `beforeLoad` with `ssr: false`, because only the browser holds the session cookie.
- `/chats` is a layout route: on mobile it shows either the list (`/chats`) or a full chat; on desktop the list is a sidebar next to the chat — keep both form factors in the same routes.
- Photos are not saved: they are processed in memory and never reach disk, the database or logs.
- The orientation level rule lives in `backend/app/analysis/rules.py`; the frontend displays the level the API returns.
