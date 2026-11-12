import OpenAI from "openai";

export function embed(
  input: string,
  inputType?: "query" | "passage",
): Promise<number[]>;
export function embed(
  input: string[],
  inputType?: "query" | "passage",
): Promise<number[][]>;
export async function embed(
  input: string | string[],
  inputType: "query" | "passage" = "passage",
): Promise<number[] | number[][]> {
  const openai = new OpenAI({
    baseURL: process.env.NVIDIA_BASE_URL,
    apiKey: process.env.NVIDIA_API_KEY,
  });
  const embedding = await openai.embeddings.create({
    model: process.env.EMBEDDINGS_MODEL!,
    input,
    encoding_format: "float",
    dimensions: 2000,
    input_type: inputType,
  } as OpenAI.Embeddings.EmbeddingCreateParams);

  const embeddings = embedding.data
    .sort((left, right) => left.index - right.index)
    .map((item) => item.embedding as unknown as number[]);

  return Array.isArray(input) ? embeddings : embeddings[0];
}
