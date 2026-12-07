import { Controller, Get, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { buildAlerts, allReceiptFlags, statementFlags, CHECK_THIS_DISCLAIMER, type Flag, type StatementLineFact } from '@snap/api-contract/anomaly';
import { highlightDeductible, type DeductibleHighlight } from '@snap/api-contract/deductible';
import type { AlertItem, CategorySetting, DocumentView } from '@snap/api-contract';
import { withTenantAs } from '@snap/db';
import { sql } from 'drizzle-orm';

import {
  CurrentUser,
  MembershipGuard,
  SessionGuard,
  WorkspaceId,
  type AuthUser,
} from '../common/auth.guard.js';
import { getDb } from '../db.js';
import { consumptionTaxFor, toWire } from '../documents/documents.controller.js';
import { listDocuments, readTenant } from '../repo.js';
import { listCategories } from '../settings/settings.repo.js';

/**
 * Alerts, "check this" flags and the deductible highlight.
 *
 * Everything here is DERIVED on read from the caller's own workspace (the
 * receipts and statement lines they already hold) by the pure functions in
 * `@snap/api-contract/anomaly` and `/deductible`. Nothing is stored, nothing
 * leaves the workspace, and no model is called, so the answers are explainable
 * and the same on every request. The only state is when the person last
 * marked the feed read, which is per process (see `lastRead`).
 */

/** Statement lines older than this are not looked at: duplicates are a recent question. */
const STATEMENT_WINDOW_DAYS = 120;

/**
 * When each person last marked a workspace's feed read. In process, like the
 * notification switches next door: a restart makes old alerts unread again,
 * which is the safe direction. A table is the follow-up if that matters.
 */
const lastRead = new Map<string, string>();

async function workspaceDocuments(user: AuthUser, tenantId: string): Promise<DocumentView[]> {
  const rows = await listDocuments(user.userId, tenantId, 'all');
  const tenant = await readTenant(user.userId, tenantId);
  const consumptionTax = await consumptionTaxFor(tenant);
  const all = rows.map((r) => toWire(r, [], [], consumptionTax(r)));
  // Same rule as the summaries: only the workspace's own currency is compared.
  return all.filter((d) => !tenant || d.currency === tenant.base_currency);
}

export async function recentStatementLines(userId: string, tenantId: string): Promise<StatementLineFact[]> {
  return withTenantAs(getDb(), userId, tenantId, async (t) => {
    const res = await t.execute<{ id: string; posted_date: string; description: string; amount: string }>(sql`
      select l.id::text as id, l.posted_date::text as posted_date,
             l.description_raw as description, l.amount_signed::text as amount
        from statement_lines l
       where l.tenant_id = ${tenantId}
         and l.posted_date >= (current_date - ${STATEMENT_WINDOW_DAYS}::int)
       order by l.posted_date desc
       limit 2000
    `);
    return res.rows.map((r) => ({
      id: r.id,
      postedDate: r.posted_date,
      description: r.description,
      amountSigned: r.amount,
    }));
  });
}

@ApiTags('alerts')
@Controller('v1/alerts')
@UseGuards(SessionGuard, MembershipGuard)
export class AlertsController {
  @Get()
  @ApiOperation({
    summary: 'Your alert feed',
    description:
      'Price rises on items you buy again, subscriptions found in your receipts, duplicate charges and unusual receipts, worked out from your own records on each request. Newest first.',
  })
  async list(@CurrentUser() user: AuthUser, @WorkspaceId() tenantId: string): Promise<AlertItem[]> {
    const [docs, lines] = await Promise.all([
      workspaceDocuments(user, tenantId),
      recentStatementLines(user.userId, tenantId),
    ]);
    return buildAlerts(docs, lines, new Date(), lastRead.get(`${user.userId}:${tenantId}`) ?? null);
  }

  @Post('read')
  @ApiOperation({ summary: 'Mark everything in the feed read' })
  markRead(@CurrentUser() user: AuthUser, @WorkspaceId() tenantId: string): void {
    lastRead.set(`${user.userId}:${tenantId}`, new Date().toISOString());
  }
}

export interface FlagsResponse {
  flags: Flag[];
  disclaimer: string;
}

@ApiTags('alerts')
@Controller('v1/flags')
@UseGuards(SessionGuard, MembershipGuard)
export class FlagsController {
  @Get()
  @ApiOperation({
    summary: 'Receipts and card statement lines worth a second look',
    description:
      'Duplicate receipts, totals that do not add up, GST that does not match, merchants that are hard to identify, and statement charges that repeat or are far above usual. Each flag carries the plain reason. These are checks, not findings of fraud.',
  })
  async list(@CurrentUser() user: AuthUser, @WorkspaceId() tenantId: string): Promise<FlagsResponse> {
    const [docs, lines] = await Promise.all([
      workspaceDocuments(user, tenantId),
      recentStatementLines(user.userId, tenantId),
    ]);
    const flags = [...allReceiptFlags(docs), ...statementFlags(lines)].sort((a, b) => b.date.localeCompare(a.date));
    return { flags, disclaimer: CHECK_THIS_DISCLAIMER };
  }

  @Get('document/:id')
  @ApiOperation({ summary: 'The flags on one receipt' })
  async forDocument(
    @CurrentUser() user: AuthUser,
    @WorkspaceId() tenantId: string,
    @Param('id') id: string,
  ): Promise<FlagsResponse> {
    const docs = await workspaceDocuments(user, tenantId);
    const doc = docs.find((d) => d.id === id);
    if (!doc) throw new NotFoundException('No such document.');
    return { flags: allReceiptFlags([doc, ...docs.filter((d) => d.id !== id)]).filter((f) => f.subjectId === id), disclaimer: CHECK_THIS_DISCLAIMER };
  }
}

@ApiTags('deductions')
@Controller('v1/deductible')
@UseGuards(SessionGuard, MembershipGuard)
export class DeductibleController {
  @Get(':documentId')
  @ApiOperation({
    summary: 'Which lines of a receipt look deductible, by category',
    description:
      'A line is highlighted when its category (or the receipt\'s) feeds a work-expense item on the tax return. Display only: it is the person\'s own filing, not tax advice, and the response says so.',
  })
  async forDocument(
    @CurrentUser() user: AuthUser,
    @WorkspaceId() tenantId: string,
    @Param('documentId') documentId: string,
  ): Promise<DeductibleHighlight> {
    const docs = await workspaceDocuments(user, tenantId);
    const doc = docs.find((d) => d.id === documentId);
    if (!doc) throw new NotFoundException('No such document.');
    const rows = await listCategories(user.userId, tenantId);
    const categories = rows.map(
      (r): CategorySetting => ({
        id: r.id,
        name: r.name,
        taxLabel: r.tax_label,
        engineRowId: r.engine_row_id,
        privateUsePercent: r.private_use_percent,
        monthlyBudget: r.monthly_budget,
        documentCount: r.document_count,
        totalSpend: r.total_spend,
        active: r.active,
        deletable: r.deletable,
      }),
    );
    return highlightDeductible(doc, categories);
  }
}
