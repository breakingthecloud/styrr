import { describe, it, expect, vi, afterEach } from 'vitest';
import { StyrRouter } from './index.js';
import { buildConverseInput, mapModelId, resolveRegion } from './providers/bedrock.js';
import { getProviderForModel } from './providers/index.js';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

describe('SoW-OSS-012 — Bedrock IDs', () => {
  it('keeps versioned Bedrock and inference-profile IDs; drops only non-numeric suffixes', () => {
    expect(mapModelId('us.anthropic.claude-sonnet-4-5-20250929-v1:0')).toBe('us.anthropic.claude-sonnet-4-5-20250929-v1:0');
    expect(mapModelId('us.amazon.nova-lite-v1:0')).toBe('us.amazon.nova-lite-v1:0');
    expect(mapModelId('global.openai.gpt-6-luna')).toBe('global.openai.gpt-6-luna');
    expect(mapModelId('meta-llama/llama-3.3-70b-instruct:free')).toBe('meta-llama/llama-3.3-70b-instruct');
    expect(mapModelId('anthropic/claude-x')).toBe('claude-x');
  });

  it('uses baseUrl as Region only when it is a Region', () => {
    expect(resolveRegion('eu-west-1')).toBe('eu-west-1');
    expect(resolveRegion('https://openrouter.ai/api/v1')).toMatch(/^[a-z]{2}-[a-z]+-\d$/);
  });

  it('routes inference-profile IDs to Bedrock without an explicit provider', () => {
    expect(getProviderForModel({ id: 'us.anthropic.claude-sonnet-5-5' }).name).toBe('bedrock');
    expect(getProviderForModel({ id: 'global.openai.gpt-6-luna' }).name).toBe('bedrock');
    expect(getProviderForModel({ id: 'gpt-4o' }).name).toBe('openai-compat');
  });
});

describe('SoW-OSS-012 — image parts', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('builds Converse image blocks and keeps string content as before', () => {
    const input = buildConverseInput({
      model: 'us.anthropic.claude-sonnet-5-5',
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: [{ type: 'image', format: 'jpeg', bytes: JPEG }, { type: 'text', text: 'review' }] },
        { role: 'user', content: 'plain' },
      ],
    });
    expect(input.system).toEqual([{ text: 'sys' }]);
    expect(input.messages[0].content).toEqual([{ image: { format: 'jpeg', source: { bytes: JPEG } } }, { text: 'review' }]);
    expect(input.messages[1].content).toEqual([{ text: 'plain' }]);
  });

  it('sends OpenAI-compatible image_url data URLs', async () => {
    let sent: any;
    vi.stubGlobal('fetch', async (_u: any, init: any) => {
      sent = JSON.parse(init.body);
      return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 });
    });
    const r = new StyrRouter({ models: [{ id: 'test/vision' }], apiKey: 'k', maxRetriesPerModel: 0 });
    await r.call([{ role: 'user', content: [{ type: 'text', text: 'hi' }, { type: 'image', format: 'png', base64: 'AAA=' }] }]);
    expect(sent.messages[0].content).toEqual([
      { type: 'text', text: 'hi' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,AAA=' } },
    ]);
  });

  it('a provider without vision fails clearly and the router falls back', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ choices: [{ message: { content: 'from-b' } }] }), { status: 200 }));
    const errors: string[] = [];
    const r = new StyrRouter({
      models: [{ id: 'huggingface/some-model', provider: 'huggingface' }, { id: 'test/vision' }],
      apiKey: 'k',
      maxRetriesPerModel: 0,
      onFallback: (_m, e) => errors.push(e),
    });
    const res = await r.call([{ role: 'user', content: [{ type: 'image', format: 'jpeg', bytes: JPEG }] }]);
    expect(res.text).toBe('from-b');
    expect(errors[0]).toContain('images not supported by huggingface');
  });
});
