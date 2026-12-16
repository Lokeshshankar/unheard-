import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createCompanionApp, MAX_CONCURRENT_CHAT, MAX_HISTORY_TURNS, MAX_OUTPUT_TOKENS } from '../server.js';

async function withServer(
  options: Parameters<typeof createCompanionApp>[0],
  fn: (baseUrl: string) => Promise<void>
): Promise<void> {
  const { app } = createCompanionApp(options);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

async function testTenSimultaneousMockedUsers(): Promise<void> {
  let active = 0;
  let maxActive = 0;

  await withServer(
    {
      maxConcurrentChat: MAX_CONCURRENT_CHAT,
      maxQueuedChat: 15,
      chatGenerator: async ({ contents, maxOutputTokens, sessionKey }) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        try {
          assert.equal(maxOutputTokens, MAX_OUTPUT_TOKENS);
          assert.ok(contents.length <= MAX_HISTORY_TURNS + 1, 'History must be bounded');
          await new Promise((r) => setTimeout(r, 60));
          const lastText = contents[contents.length - 1]?.parts?.[0]?.text || '';
          return `Reply for ${sessionKey}: ${lastText}`;
        } finally {
          active -= 1;
        }
      },
    },
    async (baseUrl) => {
      const requests = Array.from({ length: 10 }, (_, idx) => {
        const sessionId = `concurrent_user_${idx + 1}_session`;
        const oversizedHistory = Array.from({ length: 20 }, (__, turnIdx) => ({
          role: turnIdx % 2 === 0 ? 'user' : 'model',
          text: `user-${idx + 1}-history-${turnIdx}`,
        }));

        return fetch(`${baseUrl}/api/companion/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Companion-Session': sessionId,
          },
          body: JSON.stringify({
            message: `Hello from user ${idx + 1}`,
            history: oversizedHistory,
          }),
        }).then(async (res) => ({
          idx,
          sessionId,
          status: res.status,
          body: (await res.json()) as { reply?: string; error?: string },
        }));
      });

      const results = await Promise.all(requests);
      for (const r of results) {
        assert.equal(r.status, 200, `User ${r.idx + 1} failed with ${r.status}: ${r.body.error}`);
        assert.ok(
          r.body.reply?.includes(`sess:${r.sessionId}`) &&
            r.body.reply?.includes(`Hello from user ${r.idx + 1}`),
          `Session isolation check failed for user ${r.idx + 1}`
        );
      }
      assert.ok(
        maxActive <= MAX_CONCURRENT_CHAT,
        `Expected max active <= ${MAX_CONCURRENT_CHAT}, got ${maxActive}`
      );
      assert.ok(maxActive >= 2, `Expected concurrent execution, got maxActive=${maxActive}`);
    }
  );
  console.log('PASS: 10 simultaneous mocked users completed with bounded concurrency and strict session isolation.');
}

async function testQueueOverflowReturnsTemporaryBusy(): Promise<void> {
  await withServer(
    {
      maxConcurrentChat: 2,
      maxQueuedChat: 3,
      chatGenerator: async () => {
        await new Promise((r) => setTimeout(r, 120));
        return 'ok';
      },
    },
    async (baseUrl) => {
      const requests = Array.from({ length: 8 }, (_, idx) =>
        fetch(`${baseUrl}/api/companion/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Companion-Session': `overflow_sess_${idx + 1}`,
          },
          body: JSON.stringify({ message: `Burst ${idx + 1}`, history: [] }),
        }).then(async (res) => ({
          status: res.status,
          body: (await res.json()) as { code?: string; error?: string },
        }))
      );

      const results = await Promise.all(requests);
      const okCount = results.filter((r) => r.status === 200).length;
      const busyCount = results.filter(
        (r) => r.status === 503 && r.body.code === 'SERVER_BUSY'
      ).length;

      assert.equal(okCount, 5, `Expected 2 active + 3 queued = 5 succeeded, got ${okCount}`);
      assert.equal(busyCount, 3, `Expected 3 queue-full 503 SERVER_BUSY responses, got ${busyCount}`);
    }
  );
  console.log('PASS: Queue overflow returned HTTP 503 SERVER_BUSY without dropping queued work.');
}

async function testSessionRateIsolationAndQuotaNoRetry(): Promise<void> {
  let quotaCalls = 0;

  await withServer(
    {
      sessionRateMaxRequests: 2,
      ipRateMaxRequests: 100,
      chatGenerator: async ({ contents }) => {
        const text = contents[contents.length - 1]?.parts?.[0]?.text || '';
        if (text === 'trigger-429') {
          quotaCalls += 1;
          throw new Error(
            '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"Quota exceeded"}}'
          );
        }
        return `ok:${text}`;
      },
    },
    async (baseUrl) => {
      // Session A hits per-session limit on 3rd request
      for (let i = 0; i < 2; i++) {
        const res = await fetch(`${baseUrl}/api/companion/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Companion-Session': 'rate_session_alpha',
          },
          body: JSON.stringify({ message: `msg-${i}`, history: [] }),
        });
        assert.equal(res.status, 200);
      }

      const limited = await fetch(`${baseUrl}/api/companion/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Companion-Session': 'rate_session_alpha',
        },
        body: JSON.stringify({ message: 'msg-3', history: [] }),
      });
      assert.equal(limited.status, 429);
      const limitedBody = (await limited.json()) as { code?: string };
      assert.equal(limitedBody.code, 'SESSION_RATE_LIMITED');

      // Session B on the exact same IP is unaffected and verifies 429 RESOURCE_EXHAUSTED is never retried
      const quotaRes = await fetch(`${baseUrl}/api/companion/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Companion-Session': 'rate_session_beta',
        },
        body: JSON.stringify({ message: 'trigger-429', history: [] }),
      });
      assert.equal(quotaRes.status, 429);
      const quotaBody = (await quotaRes.json()) as { code?: string };
      assert.equal(quotaBody.code, 'RESOURCE_EXHAUSTED');
      assert.equal(quotaCalls, 1, '429 RESOURCE_EXHAUSTED must never be retried');
    }
  );
  console.log('PASS: Per-session rate limits isolate sessions and 429 RESOURCE_EXHAUSTED is not retried.');
}

async function testTimeoutAndCancellation(): Promise<void> {
  let upstreamAbortedOnTimeout = false;
  let upstreamAbortedOnClientCancel = false;

  await withServer(
    {
      chatTimeoutMs: 120,
      chatGenerator: async ({ contents, abortSignal }) => {
        const text = contents[contents.length - 1]?.parts?.[0]?.text || '';
        return await new Promise<string>((resolve) => {
          const timer = setTimeout(() => resolve('late reply'), 1500);
          abortSignal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              if (text === 'slow-timeout') upstreamAbortedOnTimeout = true;
              if (text === 'client-cancel') upstreamAbortedOnClientCancel = true;
            },
            { once: true }
          );
        });
      },
    },
    async (baseUrl) => {
      const timeoutRes = await fetch(`${baseUrl}/api/companion/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Companion-Session': 'timeout_session_1',
        },
        body: JSON.stringify({ message: 'slow-timeout', history: [] }),
      });
      assert.equal(timeoutRes.status, 504);
      const timeoutBody = (await timeoutRes.json()) as { code?: string };
      assert.equal(timeoutBody.code, 'AI_TIMEOUT');
      assert.equal(upstreamAbortedOnTimeout, true);

      const clientAbort = new AbortController();
      setTimeout(() => clientAbort.abort(), 40);
      await assert.rejects(
        () =>
          fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Companion-Session': 'cancel_session_1',
            },
            body: JSON.stringify({ message: 'client-cancel', history: [] }),
            signal: clientAbort.signal,
          }),
        (err: Error) => err.name === 'AbortError'
      );
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(upstreamAbortedOnClientCancel, true);
    }
  );
  console.log('PASS: Server timeout (504 AI_TIMEOUT) and client abort cancellation propagate cleanly.');
}

async function main(): Promise<void> {
  await testTenSimultaneousMockedUsers();
  await testQueueOverflowReturnsTemporaryBusy();
  await testSessionRateIsolationAndQuotaNoRetry();
  await testTimeoutAndCancellation();
  console.log('ALL CONCURRENCY, QUOTA, TIMEOUT & CANCELLATION TESTS PASSED.');
}

main().catch((err) => {
  console.error('Concurrency test failed:', err);
  process.exit(1);
});
