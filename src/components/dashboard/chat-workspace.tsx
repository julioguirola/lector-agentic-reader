"use client";

import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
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
import { Skeleton } from "@/components/ui/skeleton";
import ResponseMarkdown from "@/components/dashboard/response-markdown";

type ChatSummary = { id: string; title: string };

type ChunkSummary = {
  id: string;
  documentId: string;
  documentName: string;
  chunkIndex: number;
  content: string;
  isPrimary: boolean;
};

type ChatMessage = {
  id: string;
  question: string;
  answer: string;
  createdAt: Date;
  chunks: ChunkSummary[];
  pending?: boolean;
};

function ContextChunks({ chunks }: { chunks: ChunkSummary[] }) {
  if (!chunks.length) return null;

  return (
    <details className="mt-2 w-full border rounded-md border-border p-2 text-sm">
      <summary
        className="cursor-pointer list-item font-medium text-foreground hover:underline selection:bg-primary selection:text-primary-foreground"
      >
        Show document context ({chunks.length} section{
          chunks.length !== 1 ? "s" : ""
        } used)
      </summary>
      <div className="mt-2 space-y-2">
        {[...chunks]
          .sort(
            (a, b) =>
              BigInt(a.id) < BigInt(b.id)
                ? -1
                : BigInt(a.id) > BigInt(b.id)
                  ? 1
                  : 0,
          )
          .map((chunk) => (
            <div
              key={`${chunk.documentId}-${chunk.chunkIndex}`}
              className={`p-2 rounded border ${chunk.isPrimary ? "border-primary bg-primary/10" : "border-border bg-muted"}`}
            >
              <p className="flex items-center gap-1 text-[0.75em] leading-4 text-muted-foreground truncate">
                {chunk.isPrimary && (
                  <span className="mr-1 text-[0.65em] px-1.5 py-0.5 rounded bg-primary text-primary-foreground text-xs font-medium">
                    Principal
                  </span>
                )}
                {chunk.documentName} &middot; section {chunk.chunkIndex + 1}
              </p>
              <p className="mt-1 text-[0.85em] leading-5 text-foreground">
                {chunk.content}
              </p>
            </div>
          ))}
      </div>
    </details>
  );
}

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
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loadingChatId, setLoadingChatId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function selectChat(chatId: string) {
    if (loadingChatId === chatId || pending) return;
    setError(null);
    setLoadingChatId(chatId);
    startTransition(async () => {
      try {
        const result = await getChatMessages(chatId);
        if (result.error) {
          setError(result.error);
          return;
        }
        setActiveChatId(chatId);
        setMessages(result.messages);
      } finally {
        setLoadingChatId(null);
      }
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
    const optimisticMessage: ChatMessage = {
      id: `optimistic-${Date.now()}`,
      question: text,
      answer: "",
      chunks: [],
      createdAt: new Date(),
      pending: true,
    };
    setMessages((current) => [...current, optimisticMessage]);
    startTransition(async () => {
      const result = await sendChatMessage(activeChatId, text);
      if (result.error) {
        setError(result.error);
        setQuestion(text);
        setMessages((current) =>
          current.filter((message) => message.id !== optimisticMessage.id),
        );
        return;
      }
      if (!result.chat || !result.message) {
        setError("The answer could not be generated.");
        setQuestion(text);
        setMessages((current) =>
          current.filter((message) => message.id !== optimisticMessage.id),
        );
        return;
      }
      if (!chatList.some((chat) => chat.id === result.chat.id)) {
        setChatList((current) => [result.chat!, ...current]);
      }
      setActiveChatId(result.chat.id);
      setMessages((current) =>
        current.map((message) =>
          message.id === optimisticMessage.id
            ? { ...result.message, id: result.message.id }
            : message,
        ),
      );
    });
  }

  function handleQuestionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <div className="grid h-[calc(100dvh-11rem)] min-h-225 gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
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
                  disabled={pending}
                  aria-busy={loadingChatId === chat.id}
                  className={`w-full truncate px-2 py-2 text-left text-xs transition-colors hover:bg-muted disabled:cursor-wait disabled:opacity-60 ${activeChatId === chat.id ? "bg-muted font-medium" : "text-muted-foreground"}`}
                >
                  {chat.title}
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="flex h-full min-h-0 flex-col">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-3 sm:px-6">
          <CardTitle>
            {activeChatId
              ? chatList.find((chat) => chat.id === activeChatId)?.title
              : "New chat"}
          </CardTitle>
          <Button variant="outline" size="sm" onClick={startNewChat}>
            <RiAddLine />
            New chat
          </Button>
        </CardHeader>
        <CardContent className="flex min-h-0 flex-1 flex-col gap-4 p-4 sm:p-6">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-2">
            {loadingChatId ? (
              <div
                className="space-y-4"
                aria-label="Loading conversation"
                aria-live="polite"
              >
                <Skeleton className="h-12 w-3/5 self-end" />
                <Skeleton className="h-16 w-4/5" />
                <Skeleton className="h-10 w-1/2 self-end" />
              </div>
            ) : messages.length === 0 ? (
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
                  className="space-y-2"
                >
                  <div className="flex justify-end">
                    <div
                      className="max-w-[85%] whitespace-pre-wrap px-3 py-2 text-sm leading-6 rounded-lg bg-primary text-primary-foreground"
                    >
                      {message.question}
                    </div>
                  </div>
                  {message.pending ? (
                    <div className="flex justify-start">
                      <RiLoader4Line
                        className="size-4 animate-spin"
                        aria-label="Generating answer"
                      />
                    </div>
                  ) : (
                    <div className="flex justify-start">
                      <div
                        className="max-w-[85%] whitespace-pre-wrap px-3 py-2 text-sm leading-6 rounded-lg bg-muted text-foreground"
                      >
                        <ResponseMarkdown text={message.answer} />
                        <ContextChunks chunks={message.chunks} />
                      </div>
                    </div>
                  )}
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
              onKeyDown={handleQuestionKeyDown}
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
              <RiArrowUpLine />
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
