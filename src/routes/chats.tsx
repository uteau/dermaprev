import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { ChatList } from "@/components/dermaprev/ChatList";

export const Route = createFileRoute("/chats")({
  component: ChatsLayout,
});

function ChatsLayout() {
  const { pathname } = useLocation();
  const isIndex = pathname.replace(/\/$/, "") === "/chats";

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      {/* Lista: pantalla completa en móvil (solo en /chats), barra lateral en web */}
      <aside
        className={cn(
          "h-full w-full shrink-0 border-r bg-sidebar md:flex md:w-[360px] lg:w-[392px]",
          isIndex ? "flex" : "hidden",
        )}
      >
        <ChatList />
      </aside>
      <main className={cn("h-full min-w-0 flex-1 flex-col", isIndex ? "hidden md:flex" : "flex")}>
        <Outlet />
      </main>
    </div>
  );
}
