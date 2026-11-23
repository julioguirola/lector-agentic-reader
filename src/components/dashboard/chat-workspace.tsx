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
  RiAddLine,
  RiFileTextLine,
  RiDatabase2Line,
} from "@remixicon/react";

import { getChatMessages, type ChatStepEvent } from "@/app/dashboard/chat/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import ResponseMarkdown from "@/components/dashboard/response-markdown";
import { BarChartDemo } from "@/components/dashboard/estadisticas/bar-chart";
import { LineChartDemo } from "@/components/dashboard/estadisticas/line-chart";
import { PieChartDemo } from "@/components/dashboard/estadisticas/pie-chart";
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

export type ChatMessage = {
  id: string;
  question: string;
  answer: string;
  createdAt: Date;
  chunks: ChunkSummary[];
  databaseName?: string | null;
  tableData?: Record<string, unknown>[];
  chartData?: ChartDataPayload | null;
  source?: "documents" | "database" | "both" | "none";
  sql?: string;
  rows?: Record<string, unknown>[];
  rowCount?: number;
  pending?: boolean;
};

function ContextChunks({
  chunks,
  databaseName,
}: {
  chunks: ChunkSummary[];
  databaseName?: string | null;
}) {
  if (!chunks.length && !databaseName) return null;

  // Unique document names used in this response
  const documentNames = Array.from(
    new Set(chunks.map((chunk) => chunk.documentName)),
  ).filter(Boolean);

  return (
    <details className="mt-2 w-full border rounded-md border-border p-2 text-sm">
      <summary className="cursor-pointer list-item font-medium text-foreground hover:underline selection:bg-primary selection:text-primary-foreground">
        Sources used
      </summary>
      <div className="mt-2 space-y-2">
        {documentNames.length > 0 && (
          <div>
            <p className="text-[0.75em] leading-4 text-muted-foreground mb-1">
              Documents
            </p>
            <ul className="space-y-1 text-[0.85em] leading-5 text-foreground">
              {documentNames.map((name) => (
                <li key={name} className="flex items-center gap-1">
                  <RiFileTextLine className="size-3.5 text-muted-foreground" />
                  {name}
                </li>
              ))}
            </ul>
          </div>
        )}
        {databaseName && (
          <div className="border-t pt-2">
            <p className="text-[0.75em] leading-4 text-muted-foreground mb-1">
              Database
            </p>
            <div className="flex items-center gap-1 text-[0.85em] leading-5 text-foreground">
              <RiDatabase2Line className="size-3.5 text-muted-foreground" />
              {databaseName}
            </div>
          </div>
        )}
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
          <CardTitle className="text-sm">{chartData.title} (Bar)</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <BarChartDemo data={chartData} />
        </CardContent>
      </Card>

      <Card className="h-full">
        <CardHeader>
          <CardTitle className="text-sm">{chartData.title} (Line)</CardTitle>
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
          <CardTitle className="text-sm">{chartData.title} (Pie)</CardTitle>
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
              <tr key={rowIndex} className="border-b border-border/50">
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

function Ellipsis() {
  return (
    <span className="flex gap-1">
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className="text-xs text-muted-foreground animate-[ellipsis_1.2s_infinite]"
          style={{ animationDelay: `${i * 0.15}s` }}
          aria-hidden="true"
        >
          .
        </span>
      ))}
    </span>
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
  const [streaming, setStreaming] = useState(false);
  const [currentStep, setCurrentStep] = useState<{
    step: string;
    message: string;
  } | null>(null);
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
        setMessages(result.messages as ChatMessage[]);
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

  async function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question.trim() || streaming) return;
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
    setStreaming(true);
    setCurrentStep(null);

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: activeChatId, question: text }),
      });

      if (!response.ok || !response.body) {
        const errText = await response.text().catch(() => "");
        throw new Error(errText || "The answer could not be generated.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalResult: {
        chat: { id: string; title: string };
        message: ChatMessage;
      } | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          if (!part.startsWith("data: ")) continue;
          const payload = JSON.parse(part.slice(6)) as ChatStepEvent;
          if (payload.step === "error") {
            throw new Error(payload.message || "Error processing message");
          }
          if (payload.step === "completed" && payload.result) {
            finalResult = payload.result as {
              chat: { id: string; title: string };
              message: ChatMessage;
            };
            setCurrentStep(null);
          } else if (payload.status === "running") {
            // Solo mostramos el paso que se está ejecutando en este momento.
            setCurrentStep({ step: payload.step, message: payload.message });
          }
        }
      }

      if (!finalResult?.chat || !finalResult?.message) {
        throw new Error("The answer could not be generated.");
      }

      if (!chatList.some((chat) => chat.id === finalResult.chat.id)) {
        setChatList((current) => [finalResult.chat, ...current]);
      }
      setActiveChatId(finalResult.chat.id);

      const newMessage: ChatMessage = {
        ...finalResult.message,
        chunks: finalResult.message.chunks || [],
        tableData: finalResult.message.tableData,
        chartData: finalResult.message.chartData,
        source: finalResult.message.source,
        sql: finalResult.message.sql,
        rows: finalResult.message.rows,
        rowCount: finalResult.message.rowCount,
        pending: false,
      };

      setMessages((current) =>
        current.map((message) =>
          message.id === optimisticMessage.id ? newMessage : message,
        ),
      );
      setSelectedMessageId(newMessage.id);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "The answer could not be generated.",
      );
      setQuestion(text);
      setMessages((current) =>
        current.filter((message) => message.id !== optimisticMessage.id),
      );
      setSelectedMessageId(null);
    } finally {
      setStreaming(false);
      setCurrentStep(null);
    }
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
    <div className="grid gap-4 lg:grid-cols-[240px_1fr] lg:grid-rows-[minmax(360px,auto)_minmax(0,1fr)]">
      <Card className="h-fit lg:row-span-2">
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

      <Card className="flex min-h-[360px] flex-col lg:col-start-2 lg:row-start-1">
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
        <CardContent className="flex min-h-0 flex-col gap-4 p-4 sm:p-6">
          <div className="max-h-[500px] min-h-32 space-y-4 overflow-y-auto pr-2 lg:max-h-[700px]">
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
                  Answers come from your documents and connected database, with
                  tables and charts.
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
                      <div className="max-w-[85%] px-3 py-2 text-sm leading-6 rounded-lg bg-muted text-foreground flex items-center gap-2">
                        {currentStep ? (
                          <>
                            <span>{currentStep.message}</span>
                            <Ellipsis />
                          </>
                        ) : (
                          <span>Working…</span>
                        )}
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
                        <ContextChunks
                          chunks={message.chunks}
                          databaseName={message.databaseName}
                        />
                      </div>
                    )}
                    {message.rowCount != null && (
                      <div className="hidden">
                        {message.rows?.length ?? 0} row(s) returned
                      </div>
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
            className="sticky bottom-0 flex items-end gap-2 border-t border-border bg-card pt-4"
          >
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={handleQuestionKeyDown}
              placeholder="Ask a question about your ERP documents and database..."
              rows={2}
              disabled={pending || streaming}
              className="resize-none"
            />
            <Button
              type="submit"
              size="icon"
              disabled={(pending || streaming) || !question.trim()}
              aria-label="Send question"
            >
              <RiArrowUpLine />
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Right panel: selected message details (table + charts) */}
      <Card className="flex flex-col lg:col-start-2 lg:row-start-2">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-3 sm:px-6">
          <CardTitle className="text-sm">Response details</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
          {selectedMessage ? (
            <div className="space-y-6">
              {selectedMessage.tableData &&
                selectedMessage.tableData.length > 0 && (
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
              {!selectedMessage.tableData && !selectedMessage.chartData && (
                <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
                  <p className="text-sm">
                    No structured data available for this response.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
              <p className="text-sm">
                Select a message to view its table and charts.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
