import type { StyrContent } from '../content.js';
export interface ProviderCallParams {
  model: string;
  messages: { role: string; content: StyrContent; tool_call_id?: string; tool_calls?: any[] }[];
  maxTokens?: number;
  temperature?: number;
  responseFormat?: 'json' | 'text';
  tools?: { type: 'function'; function: { name: string; description: string; parameters: object } }[];
  apiKey?: string;
  baseUrl?: string;
  /** Extra request headers (e.g. OpenCode Go `x-opencode-session`). */
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface ProviderCallResponse {
  text: string;
  toolCalls?: { id: string; name: string; arguments: any }[];
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
  model?: string;
}

import type { StyrStreamEvent } from '../stream.js';

export interface StyrProvider {
  readonly name: string;
  call(params: ProviderCallParams): Promise<ProviderCallResponse>;
  stream(params: ProviderCallParams): AsyncGenerator<StyrStreamEvent>;
}
