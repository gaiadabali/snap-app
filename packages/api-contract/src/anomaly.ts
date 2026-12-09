import type { AlertItem, DocumentView, Recurring } from './index';
import { detectRecurring } from './analytics';

/**
 * Alerts and "check this" flags, worked out from a person's OWN receipts and
 * statement lines. Pure functions: nothing here reads a database, calls a
 * model or sends data anywhere, so the server, the web app and the tests all
 * get the same answers.
 *
 * WORDING RULE (owner, 2026-12-07): a flag says "worth a look", never "this
 * is fraud". These are simple, explainable checks (same merchant, same amount,
 * same day; totals that do not add up; GST that does not match), not a
 * verdict, and a person decides. Every flag carries the plain reason it was
 * raised, so the screen can show it. Money is compared as integer cents.
 */

/* ── Types ─────────────────────────────────────────────────────────────── */

export type FlagKind =
  | 'duplicate_receipt'
  | 'altered_total'
  | 'gst_mismatch'
  | 'suspicious_merchant'
  | 'duplicate_charge'
  | 'unusual_charge';

export interface Flag {
  /** Stable across requests: the same problem gets the same id. */
  id: string;
  kind: FlagKind;
  subject: 'receipt' | 'statement_line';
  subjectId: string;
  /** Short and plain: "Looks like a duplicate". */
  title: string;
  /** The reason, with the numbers, so a person can judge it. */
  detail: string;
  /** The ISO date of the thing flagged. */
  date: string;
  /** App path to open it. */
  href: string;
}

/** The statement-line facts the checks need. Debits are positive. */
export interface StatementLineFact {
  id: string;
  postedDate: string;
  description: string;
  amountSigned: string;
}

export const CHECK_THIS_DISCLAIMER =
  'These are automatic checks on your own records. They point at things worth a look, they do not say anything is wrong or fraudulent. You decide.';

/* ── Small helpers ─────────────────────────────────────────────────────── */

/** Decimal string to whole cents. Non-numeric becomes 0. */
export function toCents(value: string | null | undefined): number {
  if (!value) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

const money = (cents: number): string => `AUD $${(Math.abs(cents) / 100).toFixed(2)}`;

export const normaliseName = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function dayNumber(iso: string): number {
  return Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000);
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const docHref = (id: string): string => `/app/documents/${id}`;

/* ── Receipt flags ─────────────────────────────────────────────────────── */

/** Names that say nothing about who was paid. */
const PLACEHOLDER_NAMES = new Set(['unknown', 'unknown merchant', 'n a', 'na', 'none', 'merchant', 'supplier', 'test', 'cash', 'unnamed']);

/**
 * Checks on ONE receipt. `all` is every receipt, for the checks that compare
 * (a duplicate needs another receipt to be a duplicate of).
 */
export function receiptFlags(doc: DocumentView, all: DocumentView[]): Flag[] {
  const out: Flag[] = [];
  const payable = toCents(doc.payableAmount);
  const base = { subject: 'receipt' as const, subjectId: doc.id, date: doc.issueDate, href: docHref(doc.id) };

  // 1. Duplicate: the same merchant, day and total on another receipt.
  if (payable > 0) {
    const twin = all.find(
      (o) =>
        o.id !== doc.id &&
        o.currency === doc.currency &&
        o.issueDate === doc.issueDate &&
        toCents(o.payableAmount) === payable &&
        normaliseName(o.supplierName) === normaliseName(doc.supplierName),
    );
    if (twin) {
      out.push({
        ...base,
        id: `duplicate_receipt:${[doc.id, twin.id].sort().join(':')}:${doc.id}`,
        kind: 'duplicate_receipt',
        title: 'Looks like a duplicate',
        detail: `Another receipt from ${doc.supplierName} on ${doc.issueDate} is also ${money(payable)}. If you were charged twice, ask for a refund; if you scanned it twice, delete one.`,
      });
    }
  }

  // 2. Totals that do not add up: the figures on the receipt disagree.
  const net = doc.taxExclusiveAmount === null ? null : toCents(doc.taxExclusiveAmount);
  const tax = toCents(doc.taxAmount);
  let altered: string | null = null;
  if (net !== null && payable > 0 && Math.abs(net + tax - payable) >= 5) {
    altered = `Before-GST ${money(net)} plus GST ${money(tax)} is ${money(net + tax)}, but the total reads ${money(payable)}.`;
  } else if (doc.lines.length > 0 && !doc.linesBalance && payable > 0) {
    const sum = doc.lines.reduce((a, l) => a + toCents(l.amount), 0);
    altered = `The lines add up to ${money(sum)}, but the total reads ${money(payable)}.`;
  }
  if (altered) {
    out.push({
      ...base,
      id: `altered_total:${doc.id}`,
      kind: 'altered_total',
      title: 'Totals do not add up',
      detail: `${altered} It may be a misread, or the receipt may have been changed. Compare it with the photo.`,
    });
  }

  // 3. GST that does not match the total (Australian dollars only).
  if (doc.currency === 'AUD' && payable > 0) {
    const gstFree = toCents(doc.gstFreeAmount);
    const expected = Math.round((payable - gstFree) / 11);
    const noAbn = !doc.supplierAbn || !doc.supplierAbnValid;
    if (tax > 0 && noAbn && !doc.belowTaxInvoiceThreshold) {
      out.push({
        ...base,
        id: `gst_mismatch:abn:${doc.id}`,
        kind: 'gst_mismatch',
        title: 'GST charged without a valid ABN',
        detail: `GST of ${money(tax)} is shown, but the supplier has no valid ABN on the receipt. Only a registered business can charge GST.`,
      });
    } else if (Math.abs(tax - expected) > Math.max(5, Math.round(payable * 0.005))) {
      out.push({
        ...base,
        id: `gst_mismatch:${doc.id}`,
        kind: 'gst_mismatch',
        title: 'GST looks wrong',
        detail: `GST is normally one eleventh of the taxable total. Here it is ${money(tax)}, and about ${money(expected)} was expected on ${money(payable - gstFree)}.`,
      });
    }
  }

  // 4. A merchant that is hard to trust from the receipt alone.
  const name = normaliseName(doc.supplierName);
  const letters = name.replace(/[^a-z]/g, '').length;
  const reasons: string[] = [];
  if (name === '' || PLACEHOLDER_NAMES.has(name)) reasons.push('no merchant name was readable');
  else if (letters < 3) reasons.push('the merchant name is too short to identify');
  else if (letters / name.replace(/ /g, '').length < 0.5) reasons.push('the merchant name is mostly numbers or symbols');
  if (doc.supplierAbn && !doc.supplierAbnValid) reasons.push(`the ABN ${doc.supplierAbn} does not check out`);
  if (reasons.length > 0) {
    out.push({
      ...base,
      id: `suspicious_merchant:${doc.id}`,
      kind: 'suspicious_merchant',
      title: 'Check the merchant',
      detail: `${reasons.join(' and ')}. Make sure you recognise this purchase.`.replace(/^./, (c) => c.toUpperCase()),
    });
  }
  return out;
}

/** Flags for every receipt, newest first. */
export function allReceiptFlags(docs: DocumentView[]): Flag[] {
  return docs.flatMap((d) => receiptFlags(d, docs)).sort((a, b) => b.date.localeCompare(a.date));
}

/* ── Card statement flags ──────────────────────────────────────────────── */

/**
 * Checks on statement lines: the same charge twice within two days, and a
 * charge far above what that merchant normally costs. Credits (negative) are
 * never flagged.
 */
export function statementFlags(lines: StatementLineFact[]): Flag[] {
  const out: Flag[] = [];
  const debits = lines.filter((l) => toCents(l.amountSigned) > 0);
  const key = (l: StatementLineFact): string => `${normaliseName(l.description)}|${toCents(l.amountSigned)}`;
  const base = (l: StatementLineFact) => ({
    subject: 'statement_line' as const,
    subjectId: l.id,
    date: l.postedDate,
    href: '/app/connections',
  });

  const byKey = new Map<string, StatementLineFact[]>();
  for (const l of debits) byKey.set(key(l), [...(byKey.get(key(l)) ?? []), l]);
  for (const group of byKey.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => a.postedDate.localeCompare(b.postedDate));
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      const cur = sorted[i]!;
      if (dayNumber(cur.postedDate) - dayNumber(prev.postedDate) > 2) continue;
      out.push({
        ...base(cur),
        id: `duplicate_charge:${cur.id}`,
        kind: 'duplicate_charge',
        title: 'Charged twice?',
        detail: `${cur.description} charged ${money(toCents(cur.amountSigned))} on ${prev.postedDate} and again on ${cur.postedDate}. If that was not two purchases, ask the merchant or your bank.`,
      });
    }
  }

  const byMerchant = new Map<string, StatementLineFact[]>();
  for (const l of debits) {
    const k = normaliseName(l.description);
    byMerchant.set(k, [...(byMerchant.get(k) ?? []), l]);
  }
  for (const group of byMerchant.values()) {
    if (group.length < 4) continue;
    const sorted = [...group].sort((a, b) => a.postedDate.localeCompare(b.postedDate));
    const last = sorted[sorted.length - 1]!;
    const typical = median(sorted.slice(0, -1).map((l) => toCents(l.amountSigned)));
    const amount = toCents(last.amountSigned);
    if (typical > 0 && amount >= typical * 3 && amount - typical >= 5000) {
      out.push({
        ...base(last),
        id: `unusual_charge:${last.id}`,
        kind: 'unusual_charge',
        title: 'Bigger than usual',
        detail: `${last.description} is usually about ${money(typical)}; this one was ${money(amount)} on ${last.postedDate}.`,
      });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/* ── Alerts ────────────────────────────────────────────────────────────── */

export interface PriceRise {
  merchant: string;
  item: string;
  from: number;
  to: number;
  pct: number;
  date: string;
  documentId: string;
}

/**
 * The same item, from the same merchant, costing noticeably more than the last
 * time it was bought: at least 8% and at least 10 cents on the unit price.
 * Only the most recent rise per item counts, and only within the last 90 days.
 */
export function priceRises(docs: DocumentView[], now = new Date()): PriceRise[] {
  const since = now.getTime() - 90 * 86_400_000;
  const history = new Map<string, Array<{ date: string; price: number; docId: string; merchant: string; item: string }>>();
  for (const d of docs) {
    for (const l of d.lines) {
      const item = normaliseName(l.description);
      const price = toCents(l.unitPrice);
      if (item.length < 3 || price <= 0) continue;
      const k = `${normaliseName(d.supplierName)}|${d.currency}|${item}`;
      history.set(k, [...(history.get(k) ?? []), { date: d.issueDate, price, docId: d.id, merchant: d.supplierName, item: l.description }]);
    }
  }
  const out: PriceRise[] = [];
  for (const rows of history.values()) {
    const byDay = [...rows].sort((a, b) => a.date.localeCompare(b.date));
    if (new Set(byDay.map((r) => r.docId)).size < 2) continue;
    const last = byDay[byDay.length - 1]!;
    const prior = [...byDay].reverse().find((r) => r.docId !== last.docId && r.date <= last.date);
    if (!prior || Date.parse(`${last.date}T00:00:00Z`) < since) continue;
    if (last.price - prior.price >= 10 && last.price >= prior.price * 1.08) {
      out.push({
        merchant: last.merchant,
        item: last.item,
        from: prior.price,
        to: last.price,
        pct: Math.round(((last.price - prior.price) / prior.price) * 100),
        date: last.date,
        documentId: last.docId,
      });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export interface UnusualReceipt {
  documentId: string;
  merchant: string;
  date: string;
  reason: string;
}

/**
 * Receipts that stand out against the person's own history: far above that
 * merchant's usual, dated in the future, or a large first purchase.
 */
export function unusualReceipts(docs: DocumentView[], now = new Date()): UnusualReceipt[] {
  const out: UnusualReceipt[] = [];
  const today = now.toISOString().slice(0, 10);
  const byMerchant = new Map<string, DocumentView[]>();
  for (const d of docs) {
    const k = `${normaliseName(d.supplierName)}|${d.currency}`;
    byMerchant.set(k, [...(byMerchant.get(k) ?? []), d]);
  }
  for (const d of docs) {
    const amount = toCents(d.payableAmount);
    if (amount <= 0) continue;
    const base = { documentId: d.id, merchant: d.supplierName, date: d.issueDate };
    if (d.issueDate > today) {
      out.push({ ...base, reason: `dated ${d.issueDate}, which is in the future` });
      continue;
    }
    const peers = (byMerchant.get(`${normaliseName(d.supplierName)}|${d.currency}`) ?? []).filter(
      (o) => o.id !== d.id && o.issueDate <= d.issueDate,
    );
    if (peers.length >= 3) {
      const typical = median(peers.map((o) => toCents(o.payableAmount)));
      if (typical > 0 && amount >= typical * 3 && amount - typical >= 5000) {
        out.push({ ...base, reason: `${money(amount)} is much more than the usual ${money(typical)} here` });
      }
    } else if (peers.length === 0 && amount >= 200_000 && d.currency === 'AUD') {
      out.push({ ...base, reason: `${money(amount)} is a large first purchase from this merchant` });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

const at = (iso: string): string => `${iso.slice(0, 10)}T00:00:00.000Z`;

/** A subscription whose latest charge is above the one before it. */
function subscriptionIncreases(docs: DocumentView[], subs: Recurring[]): PriceRise[] {
  const out: PriceRise[] = [];
  for (const s of subs) {
    const charges = docs
      .filter((d) => d.supplierName === s.merchant && d.currency === (s.currency ?? d.currency))
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
    const [latest, before] = charges;
    if (!latest || !before) continue;
    const to = toCents(latest.payableAmount);
    const from = toCents(before.payableAmount);
    if (from > 0 && to - from >= 10 && to >= from * 1.05) {
      out.push({
        merchant: s.merchant,
        item: 'Subscription',
        from,
        to,
        pct: Math.round(((to - from) / from) * 100),
        date: latest.issueDate,
        documentId: latest.id,
      });
    }
  }
  return out;
}

/**
 * The alert feed, from the same records the app already holds. `readUpTo` is
 * the moment the person last marked the feed read (an alert dated at or before
 * it reads as seen).
 */
export function buildAlerts(
  docs: DocumentView[],
  statement: StatementLineFact[],
  now = new Date(),
  readUpTo: string | null = null,
): AlertItem[] {
  const out: AlertItem[] = [];
  const mk = (a: Omit<AlertItem, 'readAt' | 'createdAt'> & { date: string }): void => {
    const createdAt = at(a.date);
    const { date: _d, ...rest } = a;
    out.push({ ...rest, createdAt, readAt: readUpTo && createdAt <= readUpTo ? readUpTo : null });
  };

  for (const r of priceRises(docs, now)) {
    mk({
      id: `price:${r.documentId}:${normaliseName(r.item)}`,
      kind: 'price',
      title: `${r.item} costs more at ${r.merchant}`,
      body: `${money(r.from)} last time, ${money(r.to)} now (up ${r.pct}%).`,
      href: docHref(r.documentId),
      date: r.date,
    });
  }

  const subs = detectRecurring(docs, now);
  const recentCut = now.getTime() - 45 * 86_400_000;
  for (const s of subs) {
    if (Date.parse(`${s.lastSeen}T00:00:00Z`) < recentCut) continue;
    mk({
      id: `subscription:${normaliseName(s.merchant)}`,
      kind: 'recurring',
      title: `Subscription found: ${s.merchant}`,
      body: `About ${money(toCents(s.typicalAmount))} a month, seen ${s.monthsSeen} months running. That is ${money(toCents(s.annualCost))} a year.`,
      href: '/app/analytics',
      date: s.lastSeen,
    });
  }
  for (const r of subscriptionIncreases(docs, subs)) {
    mk({
      id: `price:sub:${r.documentId}`,
      kind: 'price',
      title: `${r.merchant} went up`,
      body: `Your last charge was ${money(r.to)}, up from ${money(r.from)} (${r.pct}% more).`,
      href: docHref(r.documentId),
      date: r.date,
    });
  }

  for (const f of [...allReceiptFlags(docs), ...statementFlags(statement)]) {
    if (f.kind !== 'duplicate_receipt' && f.kind !== 'duplicate_charge') continue;
    // A duplicate receipt is flagged on both copies; the feed shows it once.
    const id = f.kind === 'duplicate_receipt' ? f.id.split(':').slice(0, 3).join(':') : f.id;
    mk({ id, kind: 'duplicate', title: f.title, body: f.detail, href: f.href, date: f.date });
  }

  for (const u of unusualReceipts(docs, now)) {
    mk({
      id: `unusual:${u.documentId}`,
      kind: 'unusual',
      title: `Unusual receipt from ${u.merchant}`,
      body: `${u.reason.charAt(0).toUpperCase()}${u.reason.slice(1)}. Worth a look.`,
      href: docHref(u.documentId),
      date: u.date,
    });
  }

  const seen = new Set<string>();
  return out
    .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
