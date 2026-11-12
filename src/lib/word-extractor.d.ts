declare module "word-extractor" {
  interface WordDocument {
    getBody(): string | null;
  }

  export default class WordExtractor {
    extract(source: string | Buffer): Promise<WordDocument>;
  }
}
