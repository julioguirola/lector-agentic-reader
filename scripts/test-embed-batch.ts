import OpenAI from "openai";

const SAMPLE_INPUTS = [
  "The quick brown fox jumps over the lazy dog.",
  "Embeddings map text into high-dimensional vectors.",
  "Batching requests can reduce latency and cost.",
  "Artificial intelligence is transforming software engineering.",
  "This script checks whether the model accepts an array of inputs.",
];

const model = process.env.EMBEDDINGS_MODEL;
if (!model) {
  console.error("EMBEDDINGS_MODEL is not set");
  process.exit(1);
}

const openai = new OpenAI({
  baseURL: process.env.NVIDIA_BASE_URL,
  apiKey: process.env.NVIDIA_API_KEY,
});

async function main() {
  console.log(`Model: ${model}`);
  console.log(`Base URL: ${process.env.NVIDIA_BASE_URL}`);
  console.log(`Batch size: ${SAMPLE_INPUTS.length}\n`);

  const start = Date.now();
  try {
    const batchResponse = await openai.embeddings.create({
      model,
      input: SAMPLE_INPUTS,
      encoding_format: "float",
      dimensions: 2000,
      input_type: "passage",
    } as unknown as OpenAI.Embeddings.EmbeddingCreateParams);
    const batchMs = Date.now() - start;

    const batchEmbeddings = batchResponse.data ?? [];
    console.log("Batch request succeeded");
    console.log(`- Embeddings returned: ${batchEmbeddings.length}`);
    console.log(
      `- Dimensions: ${batchEmbeddings[0]?.embedding?.length ?? "n/a"}`,
    );
    console.log(`- Latency: ${batchMs}ms\n`);

    // Compare batch vectors against individual requests to confirm consistency
    let mismatches = 0;
    for (let i = 0; i < SAMPLE_INPUTS.length; i++) {
      const singleResponse = await openai.embeddings.create({
        model,
        input: SAMPLE_INPUTS[i],
        encoding_format: "float",
        dimensions: 2000,
        input_type: "passage",
      } as unknown as OpenAI.Embeddings.EmbeddingCreateParams);

      const single = singleResponse.data[0].embedding as number[];
      const batched = batchEmbeddings[i]?.embedding as number[] | undefined;
      if (!batched) {
        mismatches++;
        console.log(`- Input ${i}: missing from batch response`);
        continue;
      }
      const dot = single.reduce((sum, value, j) => sum + value * batched[j], 0);
      const normSingle = Math.sqrt(
        single.reduce((sum, value) => sum + value * value, 0),
      );
      const normBatched = Math.sqrt(
        batched.reduce((sum, value) => sum + value * value, 0),
      );
      const cosine =
        normSingle === 0 || normBatched === 0
          ? 0
          : dot / (normSingle * normBatched);
      const matches = cosine > 0.9999;
      console.log(
        `- Input ${i}: cosine=${cosine.toFixed(6)} ${matches ? "match" : "DIFFERENT"}`,
      );
      if (!matches) mismatches++;
    }

    if (mismatches === 0) {
      console.log(
        `\nResult: model supports batch input and vectors match individual requests.`,
      );
    } else {
      console.log(
        `\nResult: batch input works but ${mismatches} vector(s) differ from individual requests.`,
      );
      process.exitCode = 1;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Batch request failed");
    console.error(message);
    if (error instanceof OpenAI.APIError) {
      console.error(`- Status: ${error.status}`);
      console.error(`- Code: ${error.code ?? "n/a"}`);
    }
    process.exitCode = 1;
  }
}

main();
