import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { meQuery } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { ChatList } from "@/components/dermaprev/ChatList";

export const Route = createFileRoute("/chats")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.fetchQuery(meQuery);
    if (!user) throw redirect({ to: "/" });
  },
  component: ChatsLayout,
});

function ChatsLayout() {
  const { pathname } = useLocation();
  const isIndex = pathname.replace(/\/$/, "") === "/chats";

  return (
    <div className="flex h-[calc(100dvh-var(--notice-h))] overflow-hidden bg-background">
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
