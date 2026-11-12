"use client";

import { FormEvent, useState, useTransition } from "react";
import {
  RiArrowUpLine,
  RiChat3Line,
  RiLoader4Line,
  RiAddLine,
} from "@remixicon/react";

import { getChatMessages, sendChatMessage } from "@/app/dashboard/chat/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

type ChatSummary = { id: string; title: string };
type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: Date;
};

export default function ChatWorkspace({
  chats,
  initialChatId,
  initialMessages,
}: {
  chats: ChatSummary[];
  initialChatId: string | null;
  initialMessages: ChatMessage[];
}) {
  const [chatList, setChatList] = useState(chats);
  const [activeChatId, setActiveChatId] = useState(initialChatId);
  const [messages, setMessages] = useState(initialMessages);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function selectChat(chatId: string) {
    setError(null);
    startTransition(async () => {
      const result = await getChatMessages(chatId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setActiveChatId(chatId);
      setMessages(result.messages);
    });
  }

  function startNewChat() {
    setActiveChatId(null);
    setMessages([]);
    setQuestion("");
    setError(null);
  }

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question.trim() || pending) return;
    const text = question.trim();
    setQuestion("");
    setError(null);
    startTransition(async () => {
      const result = await sendChatMessage(activeChatId, text);
      if (result.error) {
        setError(result.error);
        setQuestion(text);
        return;
      }
      if (!result.chat || !result.message) {
        setError("The answer could not be generated.");
        setQuestion(text);
        return;
      }
      if (!chatList.some((chat) => chat.id === result.chat.id)) {
        setChatList((current) => [result.chat!, ...current]);
      }
      setActiveChatId(result.chat.id);
      setMessages((current) => [
        ...current,
        {
          id: `user-${Date.now()}`,
          role: "user",
          content: text,
          createdAt: new Date(),
        },
        result.message,
      ]);
    });
  }

  return (
    <div className="grid min-h-[calc(100vh-7rem)] gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <Card className="h-fit">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-3">
          <CardTitle>Chats</CardTitle>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={startNewChat}
            aria-label="Start a new chat"
          >
            <RiAddLine />
          </Button>
        </CardHeader>
        <CardContent className="p-2">
          {chatList.length === 0 ? (
            <p className="px-2 py-4 text-xs leading-5 text-muted-foreground">
              Your conversations will appear here.
            </p>
          ) : (
            <div className="space-y-1">
              {chatList.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => selectChat(chat.id)}
                  className={`w-full truncate px-2 py-2 text-left text-xs transition-colors hover:bg-muted ${activeChatId === chat.id ? "bg-muted font-medium" : "text-muted-foreground"}`}
                >
                  {chat.title}
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="flex min-h-[calc(100vh-7rem)] flex-col">
        <CardHeader className="border-b border-border px-4 py-3 sm:px-6">
          <CardTitle>
            {activeChatId
              ? chatList.find((chat) => chat.id === activeChatId)?.title
              : "New chat"}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
          <div className="flex-1 space-y-4">
            {messages.length === 0 ? (
              <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                <RiChat3Line className="mb-3 size-8 text-muted-foreground" />
                <p className="text-sm font-medium">
                  Ask a question about your documents
                </p>
                <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                  Answers are based only on the documents in your knowledge
                  base.
                </p>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap px-3 py-2 text-sm leading-6 ${message.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}
                  >
                    {message.content}
                  </div>
                </div>
              ))
            )}
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <form
            onSubmit={submitQuestion}
            className="flex items-end gap-2 border-t border-border pt-4"
          >
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask a question about your documents..."
              rows={2}
              disabled={pending}
              className="resize-none"
            />
            <Button
              type="submit"
              size="icon"
              disabled={pending || !question.trim()}
              aria-label="Send question"
            >
              {pending ? (
                <RiLoader4Line className="animate-spin" />
              ) : (
                <RiArrowUpLine />
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
