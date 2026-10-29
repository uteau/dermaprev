import { useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ChatHeader, ChatThread, Composer } from "@/components/dermaprev/ChatThread";
import { getChat, QUESTIONS, type Chat, type Message } from "@/lib/dermaprev-data";
import { nowTime } from "@/lib/time";

export const Route = createFileRoute("/chats/$chatId")({
  loader: ({ params }) => {
    const chat = getChat(params.chatId);
    if (!chat) throw notFound();
    return { chat };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.chat.title ?? "Consulta"} · DermaPrev` },
      { name: "description", content: "Historial completo de la consulta y resultado del análisis." },
      { property: "og:title", content: `${loaderData?.chat.title ?? "Consulta"} · DermaPrev` },
      { property: "og:description", content: "Historial de la consulta de piel en DermaPrev." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  notFoundComponent: () => (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <p className="font-display text-3xl">Consulta no encontrada</p>
      <Link to="/chats" className="text-sm font-semibold text-primary hover:underline">
        Volver a mis consultas
      </Link>
    </div>
  ),
  component: ChatPage,
});

function ChatPage() {
  const { chat } = Route.useLoaderData();
  return <ExistingChat key={chat.id} chat={chat} />;
}

function ExistingChat({ chat }: { chat: Chat }) {
  const [messages, setMessages] = useState<Message[]>(chat.messages);
  const [typing, setTyping] = useState(false);

  const reply = (text: string) => {
    setTyping(true);
    setTimeout(() => {
      setTyping(false);
      setMessages((m) => [
        ...m,
        { id: crypto.randomUUID(), role: "assistant", kind: "text", text, time: nowTime() },
      ]);
    }, 1300);
  };

  return (
    <>
      <ChatHeader
        title={chat.title}
        subtitle={`${chat.bodyPart} · ${chat.dateLabel}`}
        image={chat.image}
        risk={chat.risk}
      />
      <ChatThread messages={messages} typing={typing} totalQuestions={QUESTIONS.length}>
        <p className="text-center text-xs font-medium text-muted-foreground">{chat.dateLabel}</p>
      </ChatThread>
      <Composer
        onSend={(text) => {
          setMessages((m) => [
            ...m,
            { id: crypto.randomUUID(), role: "user", kind: "text", text, time: nowTime() },
          ]);
          reply(
            "Gracias por contarme. Lo agregué al historial de esta lesión. Si notas cambios, sube una nueva foto para compararla con la anterior.",
          );
        }}
        onPhoto={(url) => {
          setMessages((m) => [
            ...m,
            { id: crypto.randomUUID(), role: "user", kind: "photo", image: url, time: nowTime() },
          ]);
          reply(
            "Recibí la nueva foto. La comparé con la anterior y no veo cambios relevantes de tamaño ni color. Seguiremos con el control programado.",
          );
        }}
      />
    </>
  );
}
