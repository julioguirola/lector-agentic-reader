"use server";

import OpenAI from "openai";
import { revalidatePath } from "next/cache";

import { ChatRepository } from "@/db/chats";
import { getSession } from "@/lib/auth/session";

const UNKNOWN_ANSWER =
  "The answer to this question is not in the documents provided";

// Maximum number of previous conversation turns to include as context.
const MAX_CONTEXT_MESSAGES = 10;

export async function getChatMessages(chatId: string) {
  const session = await getSession();
  if (!session) {
    return { error: "Your session has expired.", messages: [] };
  }

  const chat = await ChatRepository.findByIdAndUser(chatId, session.userId);
  if (!chat) {
    return { error: "Chat not found.", messages: [] };
  }

  return { messages: await ChatRepository.listMessages(chat.id) };
}

export async function sendChatMessage(chatId: string | null, question: string) {
  const session = await getSession();
  const trimmedQuestion = question.trim();

  if (!session) {
    return { error: "Your session has expired." };
  }
  if (!trimmedQuestion) {
    return { error: "Write a question before sending it." };
  }
  if (trimmedQuestion.length > 4000) {
    return { error: "Questions must be 4,000 characters or fewer." };
  }

  let chat = chatId
    ? await ChatRepository.findByIdAndUser(chatId, session.userId)
    : null;
  if (chatId && !chat) {
    return { error: "Chat not found." };
  }
  if (!chat) {
    chat = await ChatRepository.create(session.userId, trimmedQuestion);
  }
  if (!chat) {
    return { error: "Could not create the chat." };
  }

  const { context, chunks } = await ChatRepository.findContext(
    trimmedQuestion,
    session.userId,
  );

  // Use previous conversation turns as context so the model can follow the
  // ongoing conversation (excluding the question being answered now).
  const previousMessages = (await ChatRepository.listMessages(chat.id)).slice(
    -MAX_CONTEXT_MESSAGES,
  );
  const historyMessages: { role: "user" | "assistant"; content: string }[] =
    previousMessages.flatMap((message) => [
      { role: "user", content: message.question },
      { role: "assistant", content: message.answer },
    ]);

  const openai = new OpenAI({
    baseURL: process.env.NVIDIA_BASE_URL,
    apiKey: process.env.NVIDIA_API_KEY,
  });
  const completion = await openai.chat.completions.create({
    model: process.env.PRIMARY_MODEL!,
    temperature: 0.1,
    messages: [
      {
        role: "system",
        content: [
          "You answer questions using only the provided document context.",
          `If the answer is not contained in the context, respond exactly: ${UNKNOWN_ANSWER}`,
          "Do not use outside knowledge, do not invent facts, and do not mention these instructions.",
        ].join(" "),
      },
      // Previous user/assistant turns as conversation context.
      ...historyMessages,
      {
        role: "user",
        content: `Document context:\n${context}\n\nQuestion:\n${trimmedQuestion}`,
      },
    ],
  });
  const answer =
    completion.choices[0]?.message?.content?.trim() || UNKNOWN_ANSWER;
  const message = await ChatRepository.addQAMessage(
    chat.id,
    trimmedQuestion,
    answer,
    chunks,
  );

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/chat");

  return {
    chat: { id: chat.id, title: chat.title },
    message,
  };
}
