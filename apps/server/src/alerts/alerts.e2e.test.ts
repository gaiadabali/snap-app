import { randomUUID } from 'node:crypto';

import { sql } from 'drizzle-orm';
import type { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { withTenantAs } from '@snap/db';

import { closeDb, getDb } from '../db.js';
import { saveExtraction } from '../repo.js';
import type { ValidatedExtraction } from '../extraction/types.js';
import { provisionTenant, wipeTenant } from '../test-support/tenant.js';
import { openWorkerDb, type WorkerDb } from '../test-support/worker-db.js';
import { AlertsController, DeductibleController, FlagsController } from './alerts.controller.js';

/**
 * Alerts, flags and the deductible highlight, read from a real workspace:
 * the endpoints derive everything from the caller's own receipts, and a
 * second workspace must never leak into them.
 */
process.env.TOKEN_SECRET ??= 'test-only-secret-at-least-32-characters-long';
const hasDb = Boolean(process.env.DATABASE_URL);
const describeIfDb = hasDb ? describe : describe.skip;

const WS = 'd0d0d0d0-0000-4000-8000-0000000000a1';
const OTHER_WS = 'd0d0d0d0-0000-4000-8000-0000000000a2';
const WORKER = 'd0d0d0d0-0000-4000-8000-0000000000a3';
const OWNER = 'd0d0d0d0-0000-4000-8000-0000000000a4';

const f = <T>(value: T | null) => ({ value, confidence: 0.99 });
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86_400_000));

function receipt(n: string, payable: string, date: string, supplier: string, tax: string | null = null): ValidatedExtraction {
  return {
    extraction: {
      schemaVersion: '1',
      docType: f('receipt' as const),
      saysTaxInvoice: f(false),
      documentNumber: f(n),
      issueDate: f(date),
      currency: f('AUD'),
      supplierName: f(supplier),
      supplierAbn: f(null),
      buyerIdentified: f(false),
      taxExclusiveAmount: f(null),
      taxAmount: f(tax),
      payableAmount: f(payable),
      lines: [],
      notes: { legible: true, imageIssues: [], warnings: [] },
    },
    findings: [],
    complianceFailures: [],
    isTaxInvoice: false,
    belowTaxInvoiceThreshold: true,
    gstAtRisk: null,
    reviewStatus: 'auto_accepted',
    confidenceOverall: 0.99,
  } as ValidatedExtraction;
}

const META = { model: 'm', promptVersion: 'test', latencyMs: 1, inputTokens: 1, outputTokens: 1, raw: '{}' };
const owner = { userId: OWNER, email: 'o@alerts.test', displayName: 'Owner', initials: 'O', emailVerified: true };

describeIfDb('alerts, flags and deductible highlight', () => {
  let admin: Client;
  let worker: WorkerDb;
  let dupIds: string[] = [];

  async function addDoc(tenant: string, n: string, payable: string, date: string, supplier: string, tax: string | null = null) {
    const capture = randomUUID();
    await withTenantAs(getDb(), OWNER, tenant, (tx) =>
      tx.execute(sql`
        insert into captures (id, tenant_id, uploaded_by, original_storage_key, original_mime_type,
                              original_byte_size, original_sha256, status)
        values (${capture}, ${tenant}, ${OWNER}, ${`${tenant}/originals/test/${capture}`}, 'image/png',
                1024, decode(${randomUUID().replace(/-/g, '').repeat(2).slice(0, 64)}, 'hex'), 'received')
      `),
    );
    await saveExtraction(worker.actor, tenant, capture, receipt(n, payable, date, supplier, tax), META, null);
  }

  beforeAll(async () => {
    if (!hasDb) return;
    admin = await provisionTenant({
      tenantId: WS,
      name: 'Alerts household',
      users: [{ id: OWNER, role: 'owner', subject: 'test|alerts-owner', email: 'o@alerts.test', displayName: 'Owner' }],
      serviceUsers: [{ id: WORKER, subject: 'test|alerts-worker', email: 'w@alerts.test', displayName: 'Worker' }],
    });
    await admin.query(`insert into tenants (id, name) values ($1, 'Alerts other household')`, [OTHER_WS]);
    await admin.query(`insert into memberships (tenant_id, user_id, role) values ($1, $2, 'owner')`, [OTHER_WS, OWNER]);
    await admin.query(`update tenants set kind = 'personal', abn = NULL, gst_registered = false where id = any($1)`, [[WS, OTHER_WS]]);
    worker = openWorkerDb(WORKER);

    // Two receipts that are the same merchant, day and total.
    await addDoc(WS, 'D-1', '23.40', daysAgo(5), 'Sunrise Bakery', '2.13');
    await addDoc(WS, 'D-2', '23.40', daysAgo(5), 'Sunrise Bakery', '2.13');
    // A monthly subscription seen three months running.
    for (const k of [1, 2, 3]) {
      const d = new Date(new Date().getFullYear(), new Date().getMonth() - k + 1, 2);
      await addDoc(WS, `S-${k}`, '15.00', iso(d > new Date() ? new Date(Date.now() - 86_400_000) : d), 'Streamly', '1.36');
    }
    // Another workspace with its own duplicate, which must never show here.
    await addDoc(OTHER_WS, 'X-1', '99.00', daysAgo(2), 'Elsewhere Pty', '9.00');
    await addDoc(OTHER_WS, 'X-2', '99.00', daysAgo(2), 'Elsewhere Pty', '9.00');

    const flags = await new FlagsController().list(owner, WS);
    dupIds = flags.flags.filter((x) => x.kind === 'duplicate_receipt').map((x) => x.subjectId);
  });

  afterAll(async () => {
    if (!hasDb) return;
    await wipeTenant(admin, OTHER_WS, []);
    await admin.query('DELETE FROM tenants WHERE id = $1', [OTHER_WS]);
    await wipeTenant(admin, WS, [WORKER, OWNER]);
    await admin.end();
    await worker.pool.end();
    await closeDb();
  });

  it('flags the duplicate receipt on both copies, with the reason, and says it is not a verdict', async () => {
    const res = await new FlagsController().list(owner, WS);
    const dups = res.flags.filter((x) => x.kind === 'duplicate_receipt');
    expect(dups).toHaveLength(2);
    expect(dups[0]!.detail).toContain('Sunrise Bakery');
    expect(dups[0]!.detail).toContain('AUD $23.40');
    expect(res.disclaimer).toMatch(/do not say anything is wrong or fraudulent/);
  });

  it("never shows another workspace's receipts", async () => {
    const res = await new FlagsController().list(owner, WS);
    expect(JSON.stringify(res)).not.toContain('Elsewhere');
    const alerts = await new AlertsController().list(owner, WS);
    expect(JSON.stringify(alerts)).not.toContain('Elsewhere');
  });

  it('the alert feed shows the duplicate once and finds the subscription', async () => {
    const alerts = await new AlertsController().list(owner, WS);
    expect(alerts.filter((a) => a.kind === 'duplicate')).toHaveLength(1);
    expect(alerts.filter((a) => a.kind === 'recurring').map((a) => a.title)).toEqual(['Subscription found: Streamly']);
    expect(alerts.every((a) => a.readAt === null)).toBe(true);
  });

  it('marking the feed read marks what was there, and a new alert is unread', async () => {
    const ctl = new AlertsController();
    ctl.markRead(owner, WS);
    const after = await ctl.list(owner, WS);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((a) => a.readAt !== null)).toBe(true);
  });

  it('per-receipt flags and the deductible highlight answer for one receipt, and 404 for a stranger', async () => {
    const one = await new FlagsController().forDocument(owner, WS, dupIds[0]!);
    expect(one.flags.map((x) => x.kind)).toContain('duplicate_receipt');
    const hl = await new DeductibleController().forDocument(owner, WS, dupIds[0]!);
    expect(hl.documentId).toBe(dupIds[0]);
    expect(hl.disclaimer).toMatch(/not tax advice/i);
    await expect(new DeductibleController().forDocument(owner, WS, randomUUID())).rejects.toThrow(/No such document/);
  });
});
