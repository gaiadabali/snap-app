import Link from 'next/link';

import { FREE_SCANS_AT_SIGNUP } from '../pricing/credit-packs';
import { CENTS_PER_SCAN } from '../pricing/figures';
import { DOCKET, DOCKET_SHOP, aud, claimCents, gstCents, totalCents } from './docket';
import './story.css';

/**
 * The home page as one product story, told down the page in the order a
 * receipt travels: snap, read, sort, budget, watch, tax time. Every scene
 * shows one piece of the same sample docket, so a visitor can follow a single
 * purchase from the camera to the tax return.
 *
 * Nothing here waits for JavaScript or for a scroll: all of it is plain
 * server-rendered markup, so a full-page capture and a crawler see it all.
 */

function Receipt({ mode }: { mode: 'plain' | 'read' | 'claim' }) {
  return (
    <div
      className={`sa-receipt sa-receipt--${mode}`}
      role="img"
      aria-label={`A sample docket from ${DOCKET_SHOP}, ${DOCKET.length} lines, total ${aud(totalCents())}`}
    >
      <p className="sa-receipt-shop">{DOCKET_SHOP}</p>
      <p className="sa-receipt-meta">Tax invoice</p>
      <ul>
        {DOCKET.map((l) => (
          <li key={l.name} data-claim={l.claim ? '' : undefined}>
            <span>{l.name}</span>
            {mode !== 'plain' && <em>{l.gstFree ? 'GST-free' : 'GST'}</em>}
            <b>{aud(l.cents)}</b>
          </li>
        ))}
      </ul>
      <p className="sa-receipt-total">
        <span>Total</span>
        <b>{aud(totalCents())}</b>
      </p>
      {mode !== 'plain' && (
        <p className="sa-receipt-gst">
          <span>GST included</span>
          <b>{aud(gstCents())}</b>
        </p>
      )}
    </div>
  );
}

function Step({
  n,
  title,
  children,
  visual,
  tone = 'paper',
  flip = false,
  id,
}: {
  n: string;
  title: string;
  children: React.ReactNode;
  visual: React.ReactNode;
  tone?: 'paper' | 'white' | 'night';
  flip?: boolean;
  id: string;
}) {
  return (
    <section id={id} className={`sa-step sa-step--${tone}${flip ? ' sa-step--flip' : ''}`} aria-labelledby={`${id}-h`}>
      <div className="sa-wrap sa-step-grid">
        <div className="sa-step-text">
          <p className="sa-n">{n}</p>
          <h2 id={`${id}-h`} className="sa-display">
            {title}
          </h2>
          <div className="sa-copy">{children}</div>
        </div>
        <div className="sa-step-visual">{visual}</div>
      </div>
    </section>
  );
}

const BUDGETS = [
  { name: 'Groceries', spent: 512, cap: 600 },
  { name: 'Fuel', spent: 238, cap: 400 },
  { name: 'Eating out', spent: 96, cap: 200 },
  { name: 'Work gear', spent: 41, cap: 150 },
];

export function HomeStory() {
  return (
    <>
      <section className="sa-hero" aria-labelledby="sa-h1">
        <div className="sa-wrap sa-hero-grid">
          <div className="sa-hero-text">
            <p className="sa-kicker">Free to start. On Android and the web, iPhone coming.</p>
            <h1 id="sa-h1" className="sa-display sa-h1">
              Every receipt. Every line.
            </h1>
            <p className="sa-lede">
              SnapApps keeps your receipts, bills and bank statements in one place, shows where the money went, and
              hands the deductions to your tax return. Snap a docket and every line is read for you.
            </p>
            <div className="sa-actions">
              <Link href="/download" className="sa-btn sa-btn--primary">
                Get the app
              </Link>
              <Link href="/register" className="sa-btn sa-btn--ghost">
                Use it on the web
              </Link>
            </div>
            <ul className="sa-platforms" aria-label="Where you can use SnapApps">
              <li>
                <b>Android app</b> <span>beta</span>
              </li>
              <li>
                <b>Web app</b> <span>open now</span>
              </li>
              <li>
                <b>iPhone</b> <span>coming</span>
              </li>
            </ul>
          </div>
          <div className="sa-hero-visual">
            <Receipt mode="claim" />
            <p className="sa-sample">Sample screen</p>
          </div>
        </div>
      </section>

      <Step
        id="snap"
        n="01"
        title="Snap it"
        visual={
          <div className="sa-viewfinder">
            <i /> <i /> <i /> <i />
            <Receipt mode="plain" />
            <span className="sa-scanline" aria-hidden="true" />
          </div>
        }
      >
        <p>
          Point the camera at the docket. Long supermarket ones too: they get read top to bottom, not just photographed
          and filed. If a docket or invoice runs over a page, snap each page.
        </p>
        <p>
          It is not only for receipts. Bills and bank or card statements go in as PDF or CSV files, so the whole month
          sits in one place.
        </p>
      </Step>

      <Step id="read" n="02" tone="white" flip title="Every line read" visual={<Receipt mode="read" />}>
        <p>
          Each line gets its own price. GST-free groceries are split from the taxable lines, and SnapApps checks the
          docket is a valid tax invoice. The original photo stays on file for five years.
        </p>
        <p className="sa-fine">
          Sample screen. This docket totals {aud(totalCents())}, with {aud(gstCents())} GST in it.
        </p>
      </Step>

      <Step
        id="claim"
        n="03"
        title="What you can claim lights up"
        visual={
          <div className="sa-claimview">
            <Receipt mode="claim" />
            <p className="sa-claim-total">
              <span>Possible work deductions</span>
              <b>{aud(claimCents())}</b>
            </p>
          </div>
        }
      >
        <p>
          Not every dollar you spend comes back at tax time. SnapApps lights up the lines that look deductible and fades
          the rest, so the ones worth keeping stand out.
        </p>
        <p>
          Lines are sorted into work expense categories, such as work clothing, tools, phone and internet, and each
          category is tied to the matching item on your tax return.
        </p>
        <p className="sa-fine">Sample screen. What you can claim depends on you and your job.</p>
      </Step>

      <Step
        id="budget"
        n="04"
        tone="white"
        flip
        title="Budgets that tell you"
        visual={
          <div className="sa-card sa-budgets">
            <p className="sa-alert" role="status">
              <span aria-hidden="true" className="sa-dot" /> Groceries: $88 left of $600 this month
            </p>
            <ul>
              {BUDGETS.map((b) => (
                <li key={b.name} data-hot={b.spent / b.cap > 0.8 ? '' : undefined}>
                  <span>{b.name}</span>
                  <div className="sa-bar" aria-hidden="true">
                    <i style={{ width: `${Math.round((b.spent / b.cap) * 100)}%` }} />
                  </div>
                  <b>
                    ${b.spent} <small>of ${b.cap}</small>
                  </b>
                </li>
              ))}
            </ul>
          </div>
        }
      >
        <p>
          Set a monthly budget for the whole lot or for each category, such as groceries or fuel. SnapApps shows what
          you have spent against it and warns you before you run out.
        </p>
        <p className="sa-fine">Sample screen.</p>
      </Step>

      <Step
        id="watch"
        n="05"
        tone="night"
        title="Spots what looks off"
        visual={
          <div className="sa-card sa-statement">
            <p className="sa-statement-head">Card statement, November</p>
            <ul>
              <li>
                <span>Streaming plan</span>
                <em>Every month</em>
                <b>$17.99</b>
              </li>
              <li>
                <span>Gym membership</span>
                <em>Every month</em>
                <b>$24.00</b>
              </li>
              <li data-flag="">
                <span>Online store</span>
                <em>Charged twice, same day</em>
                <b>$89.00</b>
              </li>
              <li data-flag="">
                <span>Online store</span>
                <em>Charged twice, same day</em>
                <b>$89.00</b>
              </li>
              <li>
                <span>Supermarket</span>
                <b>$61.40</b>
              </li>
            </ul>
          </div>
        }
      >
        <p>
          SnapApps finds the subscriptions and standing bills hiding in your receipts and shows what each costs you over
          a year. Scan a bank or card statement and it lines the charges up with your receipts.
        </p>
        <p>
          Charges that look doubled, unfair or possibly fraudulent get flagged, so you can ask the question while you
          can still get the money back.
        </p>
        <p className="sa-fine">Sample screen.</p>
      </Step>

      <Step
        id="tax"
        n="06"
        tone="paper"
        flip
        title="Tax time, one tap"
        visual={
          <div className="sa-card sa-sheet">
            <p className="sa-sheet-head">
              <span>Deductions worksheet</span>
              <em>Free Tax Returns</em>
            </p>
            <ul>
              <li>
                <span>Work clothing and uniforms</span>
                <b>$24.95</b>
              </li>
              <li>
                <span>Work tools and equipment</span>
                <b>$15.30</b>
              </li>
            </ul>
            <p className="sa-sheet-note">Filled in from your receipts</p>
          </div>
        }
      >
        <p>
          SnapApps has an exclusive link with Free Tax Returns. Your receipt amounts go straight into the deductions
          worksheet there, so you claim what you spent instead of what you remembered.
        </p>
        <p>A bigger, easier, safer tax return, and fewer receipts lost in the glovebox.</p>
        <p className="sa-fine">Sample screen.</p>
        <Link href="/features" className="sa-link">
          See everything SnapApps does
        </Link>
      </Step>

      <section className="sa-also" aria-label="Good to know">
        <div className="sa-wrap sa-also-grid">
          <div>
            <h3 className="sa-display sa-h3">One login for the group</h3>
            <p>Sign in with your Free Tax Returns, SpamBank or YourTal account. No new password to remember.</p>
          </div>
          <div>
            <h3 className="sa-display sa-h3">Receipts or everything</h3>
            <p>Use it for receipts only, or for every bill and statement that comes through the door.</p>
          </div>
          <div>
            <h3 className="sa-display sa-h3">Yours to delete</h3>
            <p>
              Your records are yours. You can delete your account and what is in it from the{' '}
              <Link href="/delete-account">delete account</Link> page.
            </p>
          </div>
        </div>
      </section>

      <section className="sa-price" aria-labelledby="sa-price-h">
        <div className="sa-wrap sa-price-grid">
          <div>
            <h2 id="sa-price-h" className="sa-display sa-h2">
              Free to start
            </h2>
            <p className="sa-lede">
              Your first {FREE_SCANS_AT_SIGNUP} scans are free. After that a scan is {CENTS_PER_SCAN} cents. Credits
              never expire, and there is no subscription.
            </p>
            <Link href="/pricing" className="sa-btn sa-btn--primary">
              See pricing
            </Link>
          </div>
          <p className="sa-bignum" aria-hidden="true">
            {FREE_SCANS_AT_SIGNUP}
            <small>scans on us</small>
          </p>
        </div>
      </section>

      <section className="sa-final" aria-labelledby="sa-final-h">
        <div className="sa-wrap">
          <h2 id="sa-final-h" className="sa-display sa-h2">
            Snap the next one
          </h2>
          <p className="sa-lede">The Android app is in beta. The web app is open to everyone. iPhone is on its way.</p>
          <div className="sa-actions">
            <Link href="/download" className="sa-btn sa-btn--primary">
              Download for Android
            </Link>
            <Link href="/register" className="sa-btn sa-btn--ghost">
              Open the web app
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
