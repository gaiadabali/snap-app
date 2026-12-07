import { Controller, Get, Module } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { AdminModule } from './admin/admin.module.js';
import { AssistantController } from './assistant/assistant.controller.js';
import { AccountController } from './auth/account.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { YourTalSignInController } from './auth/yourtal-signin/yourtal-signin.controller.js';
import { CapturesController } from './captures/captures.controller.js';
import { BusinessController } from './business/business.controller.js';
import { CreditsController } from './credits/credits.controller.js';
import { PointsController } from './credits/points.controller.js';
import { StripeWebhookController } from './credits/stripe-webhook.controller.js';
import { GooglePlayController, GooglePlayNotificationsController } from './credits/google-play.controller.js';
import { DocumentsController } from './documents/documents.controller.js';
import { DownloadsController } from './export/downloads.controller.js';
import { CaptureDocumentController } from './captures/capture-document.controller.js';
import { DeviceReadingController } from './captures/device-reading.controller.js';
import { ReleasesController } from './releases/releases.controller.js';
import { ImagesController } from './images/images.controller.js';
import { ReportsController } from './reports/reports.controller.js';
import {
  TaxRulesCatalogueController,
  TaxRulesController,
} from './taxrules/taxrules.controller.js';
import { AlertsController, DeductibleController, FlagsController } from './alerts/alerts.controller.js';
import {
  AuthCodesController,
  MePreferencesController,
  UsageController,
} from './redesign/redesign.controller.js';
import { ReconciliationController } from './reconciliation/reconciliation.controller.js';
import { OccupationsCatalogueController, SettingsController } from './settings/settings.controller.js';
import { StatementsController } from './statements/statements.controller.js';
import { DeductionBundleController } from './deductions/deduction-bundle.controller.js';
import { FtrSendController } from './deductions/ftr-send.controller.js';
import { SummariesController } from './summaries/summaries.controller.js';
import { TransactionsController } from './transactions/transactions.controller.js';
import { WorkspacesController } from './workspaces/workspaces.controller.js';
import { FamilyController } from './teens/family.controller.js';
import { GodConsentController } from './god-consent/god-consent.controller.js';
import { DevicesController, MailController } from './mail/mail.controller.js';
import { YourtalEventsController } from './yourtal/events.controller.js';
import { YourtalLinkController } from './yourtal/yourtal.controller.js';
import { YourtalVouchersController } from './yourtal/vouchers.controller.js';
import { getDb } from './db.js';
import { MODELS } from './ai/router.js';
import { sql } from 'drizzle-orm';

/**
 * Liveness and readiness, which are different questions.
 *
 * A load balancer asks "is this process up" and a deploy asks "can it serve".
 * Answering both with one endpoint means either a database blip takes every
 * replica out of rotation, or a replica with no database keeps receiving
 * traffic. Two endpoints, two answers.
 */
@ApiTags('health')
@Controller('v1')
export class HealthController {
  @Get('health')
  @ApiOperation({ summary: 'Liveness — the process is running' })
  health(): { ok: true } {
    return { ok: true };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness — the database answers' })
  async ready(): Promise<{
    ok: boolean;
    database: 'up' | 'down';
    databaseRole: string;
    rlsEnforced: boolean;
    models: Array<{ id: string; capabilities: string[]; tier: number }>;
  }> {
    let database: 'up' | 'down' = 'down';
    // Whether this connection bypasses row-level security. Reported because a
    // superuser connection silently disables every tenant boundary in the
    // database, and nothing else about the system looks different when it does.
    let rlsEnforced = false;
    let role = 'unknown';
    try {
      const who = await getDb().execute<{ role: string; bypasses: boolean }>(sql`
        select current_user as role,
               (select bool_or(rolbypassrls or rolsuper) from pg_roles
                 where rolname = current_user) as bypasses
      `);
      database = 'up';
      role = who.rows[0]?.role ?? 'unknown';
      rlsEnforced = who.rows[0]?.bypasses === false;
    } catch {
      // Reported, not thrown: readiness reports state, it does not fail.
      database = 'down';
    }
    return {
      ok: database === 'up' && rlsEnforced,
      database,
      databaseRole: role,
      rlsEnforced,
      models: MODELS.map((m) => ({ id: m.id, capabilities: m.capabilities, tier: m.tier })),
    };
  }
}

@Module({
  imports: [AdminModule],
  controllers: [
    HealthController,
    AuthController,
    YourTalSignInController,
    AccountController,
    WorkspacesController,
    FamilyController,
    GodConsentController,
    CapturesController,
    DeviceReadingController,
    CaptureDocumentController,
    DocumentsController,
    BusinessController,
    SummariesController,
    DeductionBundleController,
    FtrSendController,
    SettingsController,
    OccupationsCatalogueController,
    DownloadsController,
    ReleasesController,
    ImagesController,
    TransactionsController,
    ReconciliationController,
    StatementsController,
    ReportsController,
    TaxRulesController,
    TaxRulesCatalogueController,
    CreditsController,
    PointsController,
    YourtalLinkController,
    YourtalEventsController,
    YourtalVouchersController,
    MailController,
    DevicesController,
    StripeWebhookController,
    GooglePlayController,
    GooglePlayNotificationsController,
    AssistantController,

    /* The 2026-09-19 mobile redesign. Read the file header before relying on
       any of these — they are in-process stubs, and the three auth-code
       routes deliberately refuse rather than pretend. */
    UsageController,
    AlertsController,
    FlagsController,
    DeductibleController,
    MePreferencesController,
    AuthCodesController,
  ],
})
export class AppModule {}
