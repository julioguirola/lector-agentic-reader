"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  RiArrowUpLine,
  RiChat3Line,
  RiLoader4Line,
  RiDatabase2Line,
} from "@remixicon/react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import ResponseMarkdown from "@/components/dashboard/response-markdown";
import { askDatabaseQuestion, getDatabaseMessages } from "@/app/dashboard/estadisticas/actions";
import type { ChartRow } from "./chart-data";

type AgentCycleStep = {
  step: number;
  type: "schema" | "sql" | "execute" | "validate" | "answer";
  message: string;
  sql?: string;
  rows?: Record<string, unknown>[];
  rowCount?: number;
};

type ChatMessage = {
  id: string;
  question: string;
  answer: string;
  cycles: AgentCycleStep[];
  sql?: string;
  rows?: Record<string, unknown>[];
  rowCount?: number;
  pending?: boolean;
};

export function DatabaseChat({
  databaseId,
  databaseName,
  chatId: propChatId,
  onChatChange,
  onChartDataChange,
}: {
  databaseId: string;
  databaseName: string;
  chatId?: string | null;
  onChatChange?: (chatId: string) => void;
  onChartDataChange?: (rows: ChartRow[] | null, question: string) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    async function loadMessages() {
      if (!propChatId) {
        setMessages([]);
        onChartDataChange?.(null, "");
        return;
      }
      const result = await getDatabaseMessages(propChatId);
      if (result.error) {
        setError(result.error);
        return;
      }
      const loadedMessages = (result.messages || []).map((msg) => ({
        id: msg.id,
        question: msg.question,
        answer: msg.answer,
        cycles: (msg.cycles || []).map((cycle) => ({
          ...cycle,
          rows: Array.isArray(cycle.rows)
            ? (cycle.rows as Record<string, unknown>[])
            : undefined,
        })),
        sql: msg.sql,
        rows: Array.isArray(msg.rows)
          ? (msg.rows as Record<string, unknown>[])
          : undefined,
        rowCount: msg.rowCount,
        pending: false,
      }));
      setMessages(loadedMessages);

      const latestWithRows = [...loadedMessages]
        .reverse()
        .find((message) => message.rows?.length);
      setSelectedMessageId(latestWithRows?.id ?? null);
      onChartDataChange?.(
        latestWithRows?.rows ?? null,
        latestWithRows?.question ?? "",
      );
    }
    loadMessages();
  }, [propChatId]);

  function submitQuestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question.trim() || pending) return;
    const text = question.trim();
    setQuestion("");
    setError(null);

    const optimisticMessage: ChatMessage = {
      id: `optimistic-${Date.now()}`,
      question: text,
      answer: "",
      cycles: [],
      pending: true,
    };
    setMessages((current) => [...current, optimisticMessage]);

    startTransition(async () => {
      const result = await askDatabaseQuestion(
        databaseId,
        text,
        propChatId ?? null,
      );
      if (result.error) {
        setError(result.error);
        setQuestion(text);
        setMessages((current) =>
          current.filter((message) => message.id !== optimisticMessage.id),
        );
        return;
      }

      // Notify parent when a new chat was created
      if (result.chatId && result.chatId !== propChatId) {
        onChatChange?.(result.chatId);
      }

      onChartDataChange?.(
        Array.isArray(result.rows)
          ? (result.rows as Record<string, unknown>[])
          : null,
        text,
      );

      setMessages((current) =>
        current.map((message) =>
          message.id === optimisticMessage.id
            ? {
                ...message,
                ...result,
                id: result.messageId ?? message.id,
                pending: false,
                question: message.question,
              }
            : message,
        ),
      );
      setSelectedMessageId(result.messageId ?? optimisticMessage.id);
    });
  }

  function handleQuestionKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function handleSelectMessage(message: ChatMessage) {
    setSelectedMessageId(message.id);
    onChartDataChange?.(message.rows ?? null, message.question);
  }

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <Card className="flex min-h-0 flex-col">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-3 sm:px-6">
          <CardTitle>
            <RiDatabase2Line className="mr-2 size-4 text-muted-foreground" />
            {databaseName}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex min-h-0 flex-1 flex-col gap-4 p-4 sm:p-6 max-h-[60vh]">
          <div className="min-h-0 max-h-full flex-1 space-y-4 overflow-y-auto overscroll-contain pr-2">
            {messages.length === 0 && !pending ? (
              <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                <RiDatabase2Line className="mb-3 size-8 text-muted-foreground" />
                <p className="text-sm font-medium">
                  Ask a question about your database
                </p>
                <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                  Questions are answered by generating read-only SQL queries
                  against your connected database.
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
                      </div>
                    )}
                  </div>
                  {message.rowCount != null && (
                    <div className="hidden">{message.rows?.length ?? 0} row(s) returned</div>
                  )}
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
              placeholder="Ask a question about your database..."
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
