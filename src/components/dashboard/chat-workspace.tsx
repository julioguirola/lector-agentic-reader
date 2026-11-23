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
  RiFileTextLine,
  RiDatabase2Line,
} from "@remixicon/react";

import { getChatMessages, sendChatMessage } from "@/app/dashboard/chat/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import ResponseMarkdown from "@/components/dashboard/response-markdown";
import {
  BarChartDemo,
} from "@/components/dashboard/estadisticas/bar-chart";
import {
  LineChartDemo,
} from "@/components/dashboard/estadisticas/line-chart";
import {
  PieChartDemo,
} from "@/components/dashboard/estadisticas/pie-chart";
type ChatSummary = { id: string; title: string };

type ChunkSummary = {
  id: string;
  documentId: string;
  documentName: string;
  chunkIndex: number;
  content: string;
  isPrimary: boolean;
};

import type { ChartData } from "@/components/dashboard/estadisticas/chart-data";

type ChartDataPayload = ChartData;

type ChatMessage = {
  id: string;
  question: string;
  answer: string;
  createdAt: Date;
  chunks: ChunkSummary[];
  tableData?: Record<string, unknown>[];
  chartData?: ChartDataPayload | null;
  source?: "documents" | "database" | "both" | "none";
  sql?: string;
  rows?: Record<string, unknown>[];
  rowCount?: number;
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

function MessageCharts({
  chartData,
  selectedMessageId,
  messageId,
}: {
  chartData: ChartDataPayload | null;
  selectedMessageId: string | null;
  messageId: string;
}) {
  const isSelected = selectedMessageId === messageId;

  if (!chartData) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        No chart data available for this response.
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <Card className="h-full">
        <CardHeader>
          <CardTitle className="text-sm">
            {chartData.title} (Bar)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <BarChartDemo data={chartData} />
        </CardContent>
      </Card>

      <Card className="h-full">
        <CardHeader>
          <CardTitle className="text-sm">
            {chartData.title} (Line)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <LineChartDemo
            data={{
              title: chartData.title,
              xKey: chartData.xKey,
              yKey: chartData.yKey,
              xLabel: chartData.xLabel,
              yLabel: chartData.yLabel,
              rows: chartData.rows,
            }}
          />
        </CardContent>
      </Card>

      <Card className="h-full">
        <CardHeader>
          <CardTitle className="text-sm">
            {chartData.title} (Pie)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <PieChartDemo
            data={{
              title: chartData.title,
              xKey: chartData.xKey,
              yKey: chartData.yKey,
              xLabel: chartData.xLabel,
              yLabel: chartData.yLabel,
              rows: chartData.rows,
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function MessageTable({
  tableData,
  selectedMessageId,
  messageId,
}: {
  tableData: Record<string, unknown>[] | undefined;
  selectedMessageId: string | null;
  messageId: string;
}) {
  const isSelected = selectedMessageId === messageId;

  if (!tableData?.length) {
    return null;
  }

  const keys = Object.keys(tableData[0]);

  return (
    <Card className={isSelected ? "bg-muted/50 border border-primary/50" : ""}>
      <CardHeader>
        <CardTitle className="text-sm">Data table</CardTitle>
      </CardHeader>
      <CardContent className="p-0 overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr>
              {keys.map((key) => (
                <th
                  key={key}
                  className="border border-border bg-background/50 px-2 py-1 text-left text-xs font-medium text-muted-foreground"
                >
                  {key}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tableData.map((row, rowIndex) => (
              <tr
                key={rowIndex}
                className="border-b border-border/50"
              >
                {keys.map((key) => (
                  <td
                    key={key}
                    className="border border-border/50 px-2 py-1 text-xs"
                  >
                    {String(row[key] ?? "")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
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
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(
    initialMessages.length > 0 ? initialMessages[0].id : null,
  );
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function selectChat(chatId: string) {
    if (loadingChatId === chatId || pending) return;
    setError(null);
    setLoadingChatId(chatId);
    setSelectedMessageId(null);
    startTransition(async () => {
      try {
        const result = await getChatMessages(chatId);
        if (result.error) {
          setError(result.error);
          return;
        }
        setActiveChatId(chatId);
        setMessages(result.messages);
        setSelectedMessageId(
          result.messages.length > 0 ? result.messages[0].id : null,
        );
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
    setSelectedMessageId(null);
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
    setSelectedMessageId(optimisticMessage.id);

    startTransition(async () => {
      const result = await sendChatMessage(activeChatId, text);
      if (result.error) {
        setError(result.error);
        setQuestion(text);
        setMessages((current) =>
          current.filter((message) => message.id !== optimisticMessage.id),
        );
        setSelectedMessageId(null);
        return;
      }

      if (!result.chat || !result.message) {
        setError("The answer could not be generated.");
        setQuestion(text);
        setMessages((current) =>
          current.filter((message) => message.id !== optimisticMessage.id),
        );
        setSelectedMessageId(null);
        return;
      }

      if (!chatList.some((chat) => chat.id === result.chat.id)) {
        setChatList((current) => [result.chat!, ...current]);
      }
      setActiveChatId(result.chat.id);

      const newMessage: ChatMessage = {
        ...result.message,
        chunks: result.message.chunks || [],
        tableData: result.message.tableData,
        chartData: result.message.chartData,
        source: result.message.source,
        sql: result.message.sql,
        rows: result.message.rows,
        rowCount: result.message.rowCount,
        pending: false,
      };

      setMessages((current) =>
        current.map((message) =>
          message.id === optimisticMessage.id ? newMessage : message,
        ),
      );
      setSelectedMessageId(newMessage.id);
    });
  }

  function handleQuestionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function handleSelectMessage(message: ChatMessage) {
    setSelectedMessageId(message.id);
  }

  const selectedMessage = messages.find((m) => m.id === selectedMessageId);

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
                  Ask a question about your ERP
                </p>
                <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                  Answers come from your documents and connected database,
                  with tables and charts.
                </p>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  onClick={() => handleSelectMessage(message)}
                  className={`space-y-2 p-2 rounded-lg cursor-pointer transition-colors duration-150 ${
                    selectedMessageId === message.id
                      ? "bg-muted/50 border border-primary/50"
                      : "hover:bg-muted/30"
                  }`}
                >
                  <div className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap px-3 py-2 text-sm leading-6 rounded-lg bg-primary text-primary-foreground">
                      {message.question}
                    </div>
                  </div>
                  <div className="flex justify-start">
                    {message.pending ? (
                      <div className="max-w-[85%] px-3 py-2 text-sm leading-6 rounded-lg bg-muted text-foreground">
                        <RiLoader4Line
                          className="size-4 animate-spin mr-1"
                          aria-label="Generating answer"
                        />
                        <span>Generating answer...</span>
                      </div>
                    ) : (
                      <div className="max-w-[85%] px-3 py-2 text-sm leading-6 rounded-lg bg-muted text-foreground">
                        <ResponseMarkdown text={message.answer} />
                        {message.source && message.source !== "none" && (
                          <div className="mt-1">
                            <span className="text-[0.65em] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium text-xs">
                              {message.source}
                            </span>
                          </div>
                        )}
                        <ContextChunks chunks={message.chunks} />
                      </div>
                    )}
                    {message.rowCount != null && (
                      <div className="hidden">{message.rows?.length ?? 0} row(s) returned</div>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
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
              placeholder="Ask a question about your ERP documents and database..."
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

      {/* Right panel: selected message details (table + charts) */}
      <Card className="flex h-full min-h-0 flex-col">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-3 sm:px-6">
          <CardTitle className="text-sm">Response details</CardTitle>
        </CardHeader>
        <CardContent className="flex min-h-0 flex-1 flex-col gap-4 p-4 sm:p-6 overflow-y-auto">
          {selectedMessage ? (
            <div className="space-y-6">
              {selectedMessage.tableData && selectedMessage.tableData.length > 0 && (
                <MessageTable
                  tableData={selectedMessage.tableData}
                  selectedMessageId={selectedMessageId}
                  messageId={selectedMessage.id}
                />
              )}
              {selectedMessage.chartData && (
                <MessageCharts
                  chartData={selectedMessage.chartData}
                  selectedMessageId={selectedMessageId}
                  messageId={selectedMessage.id}
                />
              )}
              {selectedMessage.sql && (
                <div className="border rounded-md border-border bg-background/50 p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <RiDatabase2Line className="size-3 text-muted-foreground" />
                    <span className="text-xs font-medium text-muted-foreground">SQL query</span>
                  </div>
                  <pre className="text-xs text-foreground break-all p-2 bg-muted rounded border border-border/50 overflow-x-auto">
                    {selectedMessage.sql}
                  </pre>
                </div>
              )}
              {!selectedMessage.tableData && !selectedMessage.chartData && !selectedMessage.sql && (
                <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
                  <p className="text-sm">No structured data available for this response.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
              <p className="text-sm">Select a message to view its table and charts.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
