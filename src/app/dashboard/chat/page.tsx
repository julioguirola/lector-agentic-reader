import { ChatRepository } from "@/db/chats";
import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";

import ChatWorkspace, { type ChatMessage } from "@/components/dashboard/chat-workspace";

export const instant = false;

export default async function ChatPage() {
  const session = await getSession();
  if (!session) redirect("/auth/login");

  const chats = await ChatRepository.listByUser(session.userId);
  const initialChat = chats[0] ?? null;
  const initialMessages = initialChat
    ? (await ChatRepository.listMessages(initialChat.id)) as ChatMessage[]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Chat</h1>
        <p className="text-sm text-muted-foreground">
          Ask questions about your ERP documents and connected databases.
          Answers include tables and charts.
        </p>
      </div>
      <ChatWorkspace
        chats={chats.map(({ id, title }) => ({ id, title }))}
        initialChatId={initialChat?.id ?? null}
        initialMessages={initialMessages}
      />
    </div>
  );
}
