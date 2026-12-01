/**
 * Message content: plain text (string) or an ordered list of parts (text + images).
 * SoW-OSS-012: `content: string` keeps working unchanged; parts enable vision models.
 */

export type StyrImageFormat = 'jpeg' | 'png' | 'webp' | 'gif';

export type StyrContentPart =
  | { type: 'text'; text: string }
  | { type: 'image'; format: StyrImageFormat; bytes?: Uint8Array; base64?: string };

export type StyrContent = string | StyrContentPart[];

/** Thrown by providers that cannot take image parts. The router treats it as a model failure and falls back. */
export class ImagesNotSupportedError extends Error {
  constructor(provider: string) {
    super(`images not supported by ${provider}`);
    this.name = 'ImagesNotSupportedError';
  }
}

export function hasImages(content: StyrContent | undefined | null): boolean {
  return Array.isArray(content) && content.some(p => p.type === 'image');
}

/** Text only (image parts dropped). */
export function textOf(content: StyrContent | undefined | null): string {
  if (content == null) return '';
  if (typeof content === 'string') return content;
  return content.filter((p): p is { type: 'text'; text: string } => p.type === 'text').map(p => p.text).join('\n');
}

/** Rough size for routing/context estimates: text chars + ~3,000 chars per image (~750 tokens). */
export function contentLength(content: StyrContent | undefined | null): number {
  if (content == null) return 0;
  if (typeof content === 'string') return content.length;
  return content.reduce((n, p) => n + (p.type === 'text' ? p.text.length : 3000), 0);
}

function imageBytes(p: Extract<StyrContentPart, { type: 'image' }>): Uint8Array {
  if (p.bytes) return p.bytes;
  if (p.base64) return Uint8Array.from(atob(p.base64), c => c.charCodeAt(0));
  throw new Error('image part needs bytes or base64');
}

function imageBase64(p: Extract<StyrContentPart, { type: 'image' }>): string {
  if (p.base64) return p.base64;
  if (!p.bytes) throw new Error('image part needs bytes or base64');
  let s = '';
  for (let i = 0; i < p.bytes.length; i += 0x8000) s += String.fromCharCode(...p.bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Bedrock Converse content blocks. */
export function toConverseContent(content: StyrContent): any[] {
  if (typeof content === 'string') return [{ text: content }];
  return content.map(p =>
    p.type === 'text' ? { text: p.text } : { image: { format: p.format, source: { bytes: imageBytes(p) } } }
  );
}

/** OpenAI-compatible chat content (string stays a string). */
export function toOpenAIContent(content: StyrContent): any {
  if (typeof content === 'string') return content;
  return content.map(p =>
    p.type === 'text'
      ? { type: 'text', text: p.text }
      : { type: 'image_url', image_url: { url: `data:image/${p.format};base64,${imageBase64(p)}` } }
  );
}
