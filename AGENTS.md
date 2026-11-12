<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Project rules
- Accounts use Lovable Cloud auth (email/password, Google, Apple); `/chats` is gated client-side in its `beforeLoad` (ssr: false) because the session lives in the browser. Chats, questions and results still come from `src/lib/dermaprev-data.ts` until they get real storage.
- `/chats` is a layout route: on mobile it shows either the list (`/chats`) or a full chat; on desktop the list is a sidebar next to the chat — keep both form factors in the same routes.
