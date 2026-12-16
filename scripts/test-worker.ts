import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import {
  CHAT_MODEL,
  MAX_OUTPUT_TOKENS,
  extractResponseResult,
  generateCompanionChatWithSdk,
  mapGeminiError,
} from '../worker/companion.ts';
import { createWorkerHandler } from '../worker/index.ts';
import type { WorkerEnv } from '../worker/types.ts';

async function testHealthAndStaticAssetRouting(): Promise<void> {
  let assetFetchCalled = false;
  let geminiCalledOnNonApi = false;
  const handler = createWorkerHandler({
    chatGenerator: async () => {
      geminiCalledOnNonApi = true;
      return 'unexpected';
    },
  });

  const envUnconfigured: WorkerEnv = {
    ASSETS: {
      fetch: async (req) => {
        assetFetchCalled = true;
        const url = typeof req === 'string' ? req : req.url;
        const pathname = new URL(url).pathname;
        if (pathname === '/') {
          return new Response('<!doctype html><html><body>UNHEARD</body></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        return new Response(`asset:${pathname}`, { status: 200 });
      },
    },
  };

  // GET / serves index.html via ASSETS without GEMINI_API_KEY or calling Gemini
  const homeRes = await handler(
    new Request('https://unheard.workers.dev/'),
    envUnconfigured
  );
  assert.equal(homeRes.status, 200);
  assert.equal(assetFetchCalled, true);
  assert.equal(geminiCalledOnNonApi, false);
  assert.ok((await homeRes.text()).includes('UNHEARD'));

  // Missing ASSETS binding fails cleanly with 404 rather than unhandled 500
  const noAssetsHomeRes = await handler(
    new Request('https://unheard.workers.dev/'),
    {}
  );
  assert.equal(noAssetsHomeRes.status, 404);

  // Unconfigured health reports configured: false cleanly (no chatGenerator override)
  const rawHandler = createWorkerHandler();
  const healthRes = await rawHandler(
    new Request('https://unheard.workers.dev/api/companion/health'),
    envUnconfigured
  );
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as {
    configured: boolean;
    chatModel: string;
    limits: { maxOutputTokens: number };
  };
  assert.equal(healthJson.configured, false);
  assert.equal(healthJson.chatModel, CHAT_MODEL);
  assert.equal(healthJson.limits.maxOutputTokens, MAX_OUTPUT_TOKENS);
  assert.equal(healthRes.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(healthRes.headers.get('X-Frame-Options'), 'DENY');

  // Configured health reports configured: true
  const configuredRes = await rawHandler(
    new Request('https://unheard.workers.dev/api/companion/health'),
    { ...envUnconfigured, GEMINI_API_KEY: 'test-key-never-exposed' }
  );
  assert.equal(configuredRes.status, 200);
  const configuredJson = (await configuredRes.json()) as { configured: boolean };
  assert.equal(configuredJson.configured, true);

  // Non-API route passes through to ASSETS binding
  const assetRes = await handler(
    new Request('https://unheard.workers.dev/privacy-safety'),
    envUnconfigured
  );
  assert.equal(assetRes.status, 200);
  assert.equal(await assetRes.text(), 'asset:/privacy-safety');
  assert.equal(geminiCalledOnNonApi, false);

  // Verify wrangler.jsonc and built dist/ output match and reference real assets
  const wranglerConfig = JSON.parse(fs.readFileSync('wrangler.jsonc', 'utf8')) as {
    workers_dev?: boolean;
    assets?: { directory?: string; binding?: string; run_worker_first?: string[] };
  };
  assert.equal(wranglerConfig.workers_dev, true);
  assert.equal(wranglerConfig.assets?.directory, './dist');
  assert.equal(wranglerConfig.assets?.binding, 'ASSETS');
  assert.deepEqual(wranglerConfig.assets?.run_worker_first, ['/api/*']);

  const distIndexPath = path.resolve('dist', 'index.html');
  if (fs.existsSync(distIndexPath)) {
    const html = fs.readFileSync(distIndexPath, 'utf8');
    const assetMatches = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
    assert.ok(assetMatches.length >= 2, 'Expected built JS and CSS assets in dist/index.html');
    for (const rel of assetMatches) {
      const fullPath = path.resolve('dist', rel.replace(/^\//, ''));
      assert.ok(fs.existsSync(fullPath), `Missing built asset referenced by index.html: ${rel}`);
    }
    assert.ok(fs.existsSync(path.resolve('dist', 'og-image.jpg')));
    assert.ok(fs.existsSync(path.resolve('dist', 'favicon.svg')));
    assert.ok(fs.existsSync(path.resolve('dist', '_headers')));

    const robotsTxt = fs.readFileSync(path.resolve('dist', 'robots.txt'), 'utf8');
    assert.ok(robotsTxt.includes('User-agent: *'));
    assert.ok(robotsTxt.includes('Allow: /'));
    assert.ok(robotsTxt.includes('Sitemap: https://unheard.voicecompanion.workers.dev/sitemap.xml'));

    const sitemapPath = path.resolve('dist', 'sitemap.xml');
    assert.ok(fs.existsSync(sitemapPath), 'Expected dist/sitemap.xml to exist');
    const sitemapXml = fs.readFileSync(sitemapPath, 'utf8');
    assert.ok(sitemapXml.includes('<?xml version="1.0"'));
    assert.ok(sitemapXml.includes('https://unheard.voicecompanion.workers.dev/'));
    assert.ok(sitemapXml.includes('https://unheard.voicecompanion.workers.dev/privacy-safety'));
    assert.equal(sitemapXml.includes('#'), false);
    assert.equal(sitemapXml.includes('/owner-requests'), false);
  }

  // Unknown /api/* route returns 404 JSON
  const unknownApiRes = await handler(
    new Request('https://unheard.workers.dev/api/nonexistent'),
    envUnconfigured
  );
  assert.equal(unknownApiRes.status, 404);
  const unknownJson = (await unknownApiRes.json()) as { code: string };
  assert.equal(unknownJson.code, 'API_NOT_FOUND');

  console.log('PASS: Worker GET /, /api/companion/health, ASSETS passthrough, dist assets, and 404 API routing verified.');
}

async function testChatEndpointAndSecurityBoundaries(): Promise<void> {
  // Missing key returns 500 MISSING_API_KEY (never leaks secret or mocks output)
  const unconfiguredHandler = createWorkerHandler();
  const missingKeyRes = await unconfiguredHandler(
    new Request('https://unheard.workers.dev/api/companion/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Hello', history: [] }),
    }),
    {}
  );
  assert.equal(missingKeyRes.status, 500);
  const missingKeyJson = (await missingKeyRes.json()) as { code: string };
  assert.equal(missingKeyJson.code, 'MISSING_API_KEY');

  // Valid chat with mode + mood + session isolation + secret redaction check
  let capturedInstruction = '';
  let capturedSession = '';
  let quotaCalls = 0;

  const handler = createWorkerHandler({
    sessionRateMaxRequests: 5,
    chatGenerator: async ({ contents, systemInstruction, sessionKey }) => {
      capturedInstruction = systemInstruction;
      capturedSession = sessionKey;
      const lastText = contents[contents.length - 1]?.parts?.[0]?.text || '';
      if (lastText === 'trigger-429') {
        quotaCalls += 1;
        throw new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"Quota reached"}}');
      }
      if (lastText === 'trigger-leak-check') {
        throw new Error('API key not valid: AIzaSyTestFakeKey12345678901234567890');
      }
      return `Heard you (${lastText})`;
    },
  });

  const okRes = await handler(
    new Request('https://unheard.workers.dev/api/companion/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Companion-Session': 'cf_worker_sess_01',
      },
      body: JSON.stringify({
        message: 'I feel overwhelmed today',
        listeningMode: 'untangle',
        moodContext: 'Heavy / tired',
        history: [{ role: 'user', text: 'Earlier message' }],
      }),
    }),
    { GEMINI_API_KEY: 'AIzaSyTestFakeKey12345678901234567890' }
  );
  assert.equal(okRes.status, 200);
  const okJson = (await okRes.json()) as { reply: string; model: string };
  assert.equal(okJson.reply, 'Heard you (Earlier message\nI feel overwhelmed today)');
  assert.equal(okJson.model, CHAT_MODEL);
  assert.equal(capturedSession, 'sess:cf_worker_sess_01');
  assert.ok(capturedInstruction.includes('Help me untangle this'));
  assert.ok(capturedInstruction.includes('Heavy / tired'));

  // Quota error is mapped cleanly (429) and never retried
  const quotaRes = await handler(
    new Request('https://unheard.workers.dev/api/companion/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Companion-Session': 'cf_worker_sess_02',
      },
      body: JSON.stringify({ message: 'trigger-429', history: [] }),
    }),
    { GEMINI_API_KEY: 'test-key' }
  );
  assert.equal(quotaRes.status, 429);
  assert.equal(quotaCalls, 1);

  // Secret leakage redaction verification
  const leakRes = await handler(
    new Request('https://unheard.workers.dev/api/companion/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Companion-Session': 'cf_worker_sess_03',
      },
      body: JSON.stringify({ message: 'trigger-leak-check', history: [] }),
    }),
    { GEMINI_API_KEY: 'AIzaSyTestFakeKey12345678901234567890' }
  );
  assert.equal(leakRes.status, 400);
  const leakRaw = await leakRes.text();
  assert.equal(leakRaw.includes('AIzaSyTestFakeKey'), false);

  // Oversized payload blocked cleanly
  const hugeRes = await handler(
    new Request('https://unheard.workers.dev/api/companion/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'a'.repeat(140 * 1024) }),
    }),
    { GEMINI_API_KEY: 'test-key' }
  );
  assert.equal(hugeRes.status, 413);

  console.log('PASS: Worker /api/companion/chat validates inputs, enforces rate/size limits, and redacts secrets.');
}

async function testSdkContinuationAndErrorMapping(): Promise<void> {
  // Verify generateCompanionChatWithSdk handles MAX_TOKENS continuation cleanly
  let callIndex = 0;
  const fakeAi = {
    models: {
      generateContent: async () => {
        callIndex += 1;
        if (callIndex === 1) {
          return {
            candidates: [
              {
                finishReason: 'MAX_TOKENS',
                content: { parts: [{ text: 'That sounds like it could be' }] },
              },
            ],
          };
        }
        return {
          candidates: [
            {
              finishReason: 'STOP',
              content: { parts: [{ text: 'a heavy week to carry alone.' }] },
            },
          ],
        };
      },
    },
  } as unknown as GoogleGenAI;

  const reply = await generateCompanionChatWithSdk({
    ai: fakeAi,
    contents: [{ role: 'user', parts: [{ text: 'Hello' }] }],
    systemInstruction: 'Listen warmly.',
    abortSignal: new AbortController().signal,
  });
  assert.equal(reply, 'That sounds like it could be a heavy week to carry alone.');
  assert.equal(callIndex, 2);

  // Verify extractResponseResult skips thought parts
  const extracted = extractResponseResult({
    candidates: [
      {
        finishReason: 'STOP',
        content: {
          parts: [
            { thought: true, text: 'Internal thought' },
            { text: 'Visible part 1 ' },
            { text: 'Visible part 2.' },
          ],
        },
      },
    ],
  } as never);
  assert.equal(extracted.text, 'Visible part 1 Visible part 2.');

  const mappedPerm = mapGeminiError(
    new Error('{"error":{"code":403,"status":"PERMISSION_DENIED","message":"Blocked"}}'),
    { model: CHAT_MODEL }
  );
  assert.equal(mappedPerm.status, 424);
  assert.equal(mappedPerm.code, 'PERMISSION_DENIED');

  console.log('PASS: Worker Gemini continuation, thought filtering, and error mapping verified.');
}

async function testContactAndCorsBehavior(): Promise<void> {
  const handler = createWorkerHandler({
    fetchImpl: async () =>
      new Response(JSON.stringify({ id: 'resend_msg_001' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  });

  // 1. CORS strict allowlist
  const allowedOrigin = 'https://unheard.pages.dev';
  const deniedPreflight = await handler(
    new Request('https://unheard-api.workers.dev/api/companion/chat', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    }),
    { ALLOWED_ORIGIN: allowedOrigin }
  );
  assert.equal(deniedPreflight.status, 403);

  const allowedPreflight = await handler(
    new Request('https://unheard-api.workers.dev/api/companion/chat', {
      method: 'OPTIONS',
      headers: { Origin: allowedOrigin },
    }),
    { ALLOWED_ORIGIN: allowedOrigin }
  );
  assert.equal(allowedPreflight.status, 204);
  assert.equal(allowedPreflight.headers.get('Access-Control-Allow-Origin'), allowedOrigin);

  // 2. Contact config & unconfigured returns 503 honestly
  const cfgUnconfigured = await handler(
    new Request('https://unheard.workers.dev/api/contact-requests/config'),
    {}
  );
  assert.equal(cfgUnconfigured.status, 200);
  const cfgJson = (await cfgUnconfigured.json()) as {
    emailConfigured: boolean;
    ownerQueueEnabled: boolean;
  };
  assert.equal(cfgJson.emailConfigured, false);
  assert.equal(cfgJson.ownerQueueEnabled, false);

  const unconfiguredSubmit = await handler(
    new Request('https://unheard.workers.dev/api/contact-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        preferredMethod: 'email',
        replyEmail: 'visitor@example.com',
        timezone: 'UTC',
        consentAccepted: true,
        formElapsedMs: 2500,
      }),
    }),
    {}
  );
  assert.equal(unconfiguredSubmit.status, 503);

  // 3. Configured Resend delivery succeeds with 201 and storedInOwnerQueue: false
  const okSubmit = await handler(
    new Request('https://unheard.workers.dev/api/contact-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        preferredMethod: 'email',
        replyEmail: 'visitor@example.com',
        timezone: 'UTC',
        consentAccepted: true,
        formElapsedMs: 2500,
      }),
    }),
    {
      RESEND_API_KEY: 're_test_123456789',
      OWNER_NOTIFICATION_EMAIL: 'owner@example.com',
    }
  );
  assert.equal(okSubmit.status, 201);
  const okBody = (await okSubmit.json()) as { ok: boolean; storedInOwnerQueue: boolean };
  assert.equal(okBody.ok, true);
  assert.equal(okBody.storedInOwnerQueue, false);

  // 4. Owner inbox routes fail closed cleanly on stateless Worker
  const ownerRes = await handler(
    new Request('https://unheard.workers.dev/api/owner/contact-requests'),
    {}
  );
  assert.equal(ownerRes.status, 503);

  console.log('PASS: Worker CORS allowlist, Resend contact delivery, and fail-closed owner routes verified.');
}

async function main(): Promise<void> {
  await testHealthAndStaticAssetRouting();
  await testChatEndpointAndSecurityBoundaries();
  await testSdkContinuationAndErrorMapping();
  await testContactAndCorsBehavior();
  console.log('ALL CLOUDFLARE WORKER API & SECURITY TESTS PASSED.');
}

main().catch((err) => {
  console.error('Worker test failed:', err);
  process.exit(1);
});
