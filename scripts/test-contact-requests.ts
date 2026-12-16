import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createCompanionApp } from '../server.js';
import {
  ContactRequestStore,
  EmailDeliveryError,
  StoredContactRequest,
} from '../server/contactRequests.js';

function createTempStorePath(label: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `unheard-${label}-`));
  return path.join(dir, 'contact-requests.json');
}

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

function validPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    preferredMethod: 'email',
    callbackPhone: '',
    nameOrAlias: 'Sam',
    replyEmail: 'sam.visitor@example.com',
    preferredDate: '',
    preferredTime: '',
    timeWindow: 'evening',
    timezone: 'UTC',
    availabilityNote: 'Weekdays work best',
    message: 'Just hoping someone can listen for a few minutes.',
    consentAccepted: true,
    website: '',
    formElapsedMs: 2500,
    ...overrides,
  };
}

async function testSuccessfulSubmissionsAndDataSeparation(): Promise<void> {
  const storePath = createTempStorePath('success');
  const sentEmails: Array<{ requestId: string; replyEmail: string; callbackPhone: string }> = [];

  await withServer(
    {
      contactStorePath: storePath,
      ownerPasscodeOverride: 'owner-secret-pass-2026',
      contactEmailSender: async ({ request, requestId }) => {
        sentEmails.push({
          requestId,
          replyEmail: request.replyEmail,
          callbackPhone: request.callbackPhone,
        });
        return { provider: 'custom', messageId: `msg_${requestId}` };
      },
    },
    async (baseUrl) => {
      // 1. Config reports enabled
      const cfgRes = await fetch(`${baseUrl}/api/contact-requests/config`);
      assert.equal(cfgRes.status, 200);
      const cfgBody = (await cfgRes.json()) as {
        emailConfigured: boolean;
        ownerQueueEnabled: boolean;
      };
      assert.equal(cfgBody.emailConfigured, true);
      assert.equal(cfgBody.ownerQueueEnabled, true);

      // 2. Email-only request (no phone required) + extraneous AI/mood fields that must be ignored
      const emailRes = await fetch(`${baseUrl}/api/contact-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Companion-Session': 'sess_alpha_1234' },
        body: JSON.stringify(
          validPayload({
            preferredMethod: 'email',
            callbackPhone: '+91 99999 88888', // stripped on email-only
            moodContext: 'Overwhelmed',
            letItOutText: 'Private journal entry must never be saved',
            aiTranscript: 'Private AI chat must never be saved',
          })
        ),
      });
      assert.equal(emailRes.status, 201);
      const emailBody = (await emailRes.json()) as {
        ok: boolean;
        requestId: string;
        storedInOwnerQueue: boolean;
      };
      assert.equal(emailBody.ok, true);
      assert.ok(emailBody.requestId.startsWith('req_'));
      assert.equal(emailBody.storedInOwnerQueue, true);

      // 3. Voice request with optional callback phone
      const voiceRes = await fetch(`${baseUrl}/api/contact-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Companion-Session': 'sess_beta_1234' },
        body: JSON.stringify(
          validPayload({
            preferredMethod: 'voice',
            replyEmail: '',
            callbackPhone: '+1 (415) 555-0199',
          })
        ),
      });
      assert.equal(voiceRes.status, 201);

      assert.equal(sentEmails.length, 2);
      assert.equal(sentEmails[0].callbackPhone, '');
      assert.equal(sentEmails[1].callbackPhone, '+1 (415) 555-0199');

      // Verify raw stored JSON excludes moodContext / letItOutText / aiTranscript
      const rawFile = fs.readFileSync(storePath, 'utf8');
      assert.equal(rawFile.includes('Overwhelmed'), false);
      assert.equal(rawFile.includes('Private journal entry'), false);
      assert.equal(rawFile.includes('Private AI chat'), false);
    }
  );
  fs.rmSync(path.dirname(storePath), { recursive: true, force: true });
  console.log('PASS: Successful email-only & voice submissions work and exclude session-only AI/mood/journal data.');
}

async function testUnconfiguredAndFailedEmailNeverFakeSuccess(): Promise<void> {
  const prevEnv = {
    OWNER_NOTIFICATION_EMAIL: process.env.OWNER_NOTIFICATION_EMAIL,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
  };
  delete process.env.OWNER_NOTIFICATION_EMAIL;
  delete process.env.RESEND_API_KEY;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;

  const storePath1 = createTempStorePath('unconfigured');
  const storePath2 = createTempStorePath('failed');

  try {
    await withServer(
      {
        contactStorePath: storePath1,
        ownerPasscodeOverride: 'owner-secret-pass-2026',
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/contact-requests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(validPayload()),
        });
        assert.equal(res.status, 503);
        const body = (await res.json()) as { ok: boolean; code: string };
        assert.equal(body.ok, false);
        assert.equal(body.code, 'EMAIL_NOT_CONFIGURED');
        assert.equal(fs.existsSync(storePath1), false);
      }
    );

    await withServer(
      {
        contactStorePath: storePath2,
        ownerPasscodeOverride: 'owner-secret-pass-2026',
        contactEmailSender: async () => {
          throw new EmailDeliveryError('Upstream SMTP rejected message.');
        },
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/contact-requests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(validPayload()),
        });
        assert.equal(res.status, 502);
        const body = (await res.json()) as { ok: boolean; code: string };
        assert.equal(body.ok, false);
        assert.equal(body.code, 'EMAIL_DELIVERY_FAILED');
        assert.equal(fs.existsSync(storePath2), false);
      }
    );
  } finally {
    Object.entries(prevEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
    fs.rmSync(path.dirname(storePath1), { recursive: true, force: true });
    fs.rmSync(path.dirname(storePath2), { recursive: true, force: true });
  }
  console.log('PASS: Unconfigured or failing email delivery returns 503/502 and stores nothing.');
}

async function testValidationAndSpamControls(): Promise<void> {
  const storePath = createTempStorePath('validation');
  let emailCalls = 0;

  await withServer(
    {
      contactStorePath: storePath,
      contactIpMaxRequests: 50,
      contactSessionMaxRequests: 50,
      contactEmailSender: async () => {
        emailCalls += 1;
        return { provider: 'custom' };
      },
    },
    async (baseUrl) => {
      const cases: Array<{ name: string; payload: Record<string, unknown>; expectedCode: string }> = [
        {
          name: 'missing consent',
          payload: validPayload({ consentAccepted: false }),
          expectedCode: 'CONSENT_REQUIRED',
        },
        {
          name: 'email-only without replyEmail',
          payload: validPayload({ preferredMethod: 'email', replyEmail: '' }),
          expectedCode: 'EMAIL_REQUIRED',
        },
        {
          name: 'voice without phone or email',
          payload: validPayload({ preferredMethod: 'voice', replyEmail: '', callbackPhone: '' }),
          expectedCode: 'CONTACT_CHANNEL_REQUIRED',
        },
        {
          name: 'invalid email',
          payload: validPayload({ replyEmail: 'not-an-email' }),
          expectedCode: 'INVALID_EMAIL',
        },
        {
          name: 'invalid phone',
          payload: validPayload({ preferredMethod: 'voice', callbackPhone: '123' }),
          expectedCode: 'INVALID_PHONE',
        },
        {
          name: 'invalid timezone',
          payload: validPayload({ timezone: 'Mars/Olympus_Mons' }),
          expectedCode: 'INVALID_TIMEZONE',
        },
        {
          name: 'numeric offset rejected as non-IANA timezone',
          payload: validPayload({ timezone: '+05:30' }),
          expectedCode: 'INVALID_TIMEZONE',
        },
        {
          name: 'past date',
          payload: validPayload({ preferredDate: '2020-01-01' }),
          expectedCode: 'PAST_DATE',
        },
        {
          name: 'script URI rejected',
          payload: validPayload({ message: 'Click javascript:alert(1)' }),
          expectedCode: 'UNSAFE_CONTENT',
        },
        {
          name: 'excessive URLs rejected',
          payload: validPayload({
            message: 'https://a.example https://b.example https://c.example',
          }),
          expectedCode: 'TOO_MANY_LINKS',
        },
        {
          name: 'honeypot filled',
          payload: validPayload({ website: 'https://spam-bot.example' }),
          expectedCode: 'SPAM_DETECTED',
        },
        {
          name: 'too fast bot submission',
          payload: validPayload({ formElapsedMs: 120 }),
          expectedCode: 'SUBMISSION_TOO_FAST',
        },
      ];

      for (const tc of cases) {
        const res = await fetch(`${baseUrl}/api/contact-requests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(tc.payload),
        });
        assert.equal(res.status, 400, `${tc.name} should return 400, got ${res.status}`);
        const body = (await res.json()) as { ok: boolean; code: string };
        assert.equal(body.ok, false);
        assert.equal(body.code, tc.expectedCode, `${tc.name} code mismatch`);
      }
      assert.equal(emailCalls, 0);
    }
  );
  fs.rmSync(path.dirname(storePath), { recursive: true, force: true });
  console.log('PASS: Validation, XSS/link guards, honeypot, and dwell checks block bad submissions.');
}

async function testRateLimiting(): Promise<void> {
  const storePath = createTempStorePath('ratelimit');

  await withServer(
    {
      contactStorePath: storePath,
      contactIpMaxRequests: 10,
      contactSessionMaxRequests: 2,
      contactEmailSender: async () => ({ provider: 'custom' }),
    },
    async (baseUrl) => {
      for (let i = 0; i < 2; i++) {
        const okRes = await fetch(`${baseUrl}/api/contact-requests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Companion-Session': 'rate_sess_01' },
          body: JSON.stringify(validPayload()),
        });
        assert.equal(okRes.status, 201);
      }

      const limited = await fetch(`${baseUrl}/api/contact-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Companion-Session': 'rate_sess_01' },
        body: JSON.stringify(validPayload()),
      });
      assert.equal(limited.status, 429);
      const limitedBody = (await limited.json()) as { code: string };
      assert.equal(limitedBody.code, 'CONTACT_RATE_LIMITED');
    }
  );
  fs.rmSync(path.dirname(storePath), { recursive: true, force: true });
  console.log('PASS: Contact submission rate limiting enforces 429 CONTACT_RATE_LIMITED.');
}

async function testOwnerAccessControlAndRetention(): Promise<void> {
  const storePath = createTempStorePath('owner');

  // Seed one expired record and verify auto-pruning + auth flow
  const store = new ContactRequestStore(storePath);
  const expiredRecord: StoredContactRequest = {
    id: 'req_expired_0001',
    preferredMethod: 'email',
    callbackPhone: '',
    nameOrAlias: 'Expired',
    replyEmail: 'old@example.com',
    preferredDate: '',
    preferredTime: '',
    timeWindow: 'flexible',
    timezone: 'UTC',
    availabilityNote: '',
    message: 'Should be pruned',
    consentAccepted: true,
    consentTimestamp: new Date(Date.now() - 20 * 86400_000).toISOString(),
    createdAt: new Date(Date.now() - 20 * 86400_000).toISOString(),
    expiresAt: new Date(Date.now() - 1000).toISOString(),
    emailDeliveredAt: new Date(Date.now() - 20 * 86400_000).toISOString(),
  };
  await store.add(expiredRecord);

  // Unconfigured owner passcode fails closed (503)
  await withServer(
    {
      contactStorePath: storePath,
      ownerPasscodeOverride: '',
    },
    async (baseUrl) => {
      const loginRes = await fetch(`${baseUrl}/api/owner/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'anything-here' }),
      });
      assert.equal(loginRes.status, 503);

      const listRes = await fetch(`${baseUrl}/api/owner/contact-requests`);
      assert.equal(listRes.status, 503);
    }
  );

  // Configured owner passcode enforces strict auth + CRUD + pruning
  await withServer(
    {
      contactStorePath: storePath,
      ownerPasscodeOverride: 'owner-secret-pass-2026',
      contactEmailSender: async () => ({ provider: 'custom' }),
    },
    async (baseUrl) => {
      // Unauthenticated visitor blocked
      const unauthGet = await fetch(`${baseUrl}/api/owner/contact-requests`);
      assert.equal(unauthGet.status, 401);

      const unauthDel = await fetch(`${baseUrl}/api/owner/contact-requests`, { method: 'DELETE' });
      assert.equal(unauthDel.status, 401);

      const badLogin = await fetch(`${baseUrl}/api/owner/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'wrong-passcode' }),
      });
      assert.equal(badLogin.status, 401);

      // Submit two valid requests
      const sub1 = await fetch(`${baseUrl}/api/contact-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Companion-Session': 'owner_test_1' },
        body: JSON.stringify(validPayload({ nameOrAlias: 'First' })),
      });
      assert.equal(sub1.status, 201);
      const { requestId: id1 } = (await sub1.json()) as { requestId: string };

      const sub2 = await fetch(`${baseUrl}/api/contact-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Companion-Session': 'owner_test_2' },
        body: JSON.stringify(validPayload({ nameOrAlias: 'Second' })),
      });
      assert.equal(sub2.status, 201);

      // Owner signs in
      const loginRes = await fetch(`${baseUrl}/api/owner/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'owner-secret-pass-2026' }),
      });
      assert.equal(loginRes.status, 200);
      const { token } = (await loginRes.json()) as { token: string };
      assert.ok(token.length > 20);

      // Owner lists active requests (expired one must have been auto-pruned)
      const listRes = await fetch(`${baseUrl}/api/owner/contact-requests`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as { requests: StoredContactRequest[] };
      assert.equal(listBody.requests.length, 2);
      assert.equal(
        listBody.requests.some((r) => r.id === 'req_expired_0001'),
        false
      );

      // Delete one request
      const delOne = await fetch(`${baseUrl}/api/owner/contact-requests/${id1}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(delOne.status, 200);

      const listAfterOne = await fetch(`${baseUrl}/api/owner/contact-requests`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const listAfterOneBody = (await listAfterOne.json()) as { requests: StoredContactRequest[] };
      assert.equal(listAfterOneBody.requests.length, 1);

      // Delete all requests
      const delAll = await fetch(`${baseUrl}/api/owner/contact-requests`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(delAll.status, 200);

      const listAfterAll = await fetch(`${baseUrl}/api/owner/contact-requests`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const listAfterAllBody = (await listAfterAll.json()) as { requests: StoredContactRequest[] };
      assert.equal(listAfterAllBody.requests.length, 0);
    }
  );
  fs.rmSync(path.dirname(storePath), { recursive: true, force: true });
  console.log('PASS: Owner auth blocks unauthorized visitors, prunes expired entries, and supports delete controls.');
}

async function main(): Promise<void> {
  await testSuccessfulSubmissionsAndDataSeparation();
  await testUnconfiguredAndFailedEmailNeverFakeSuccess();
  await testValidationAndSpamControls();
  await testRateLimiting();
  await testOwnerAccessControlAndRetention();
  console.log('ALL CONTACT REQUEST & OWNER SECURITY TESTS PASSED.');
}

main().catch((err) => {
  console.error('Contact request test failed:', err);
  process.exit(1);
});
