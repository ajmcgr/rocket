// Isolated PostgreSQL check of the acquisition exclusivity migration.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema deals_private;
  create table public.rocket_deals (id uuid primary key, app_id uuid not null, seller_id uuid not null);
  create table public.rocket_deal_financials (deal_id uuid primary key, transaction_status text not null);
  create table public.rocket_deal_events (deal_id uuid not null, event text not null);
  create table public.rocket_deal_escrow (deal_id uuid primary key, provider_status text not null);
  create table public.rocket_acquisition_listings (
    app_id uuid primary key, seller_user_id uuid not null, status text not null,
    review_status text not null, asking_price_cents bigint, approved_at timestamptz,
    updated_at timestamptz not null default now()
  );
`);
await db.exec(readFileSync("supabase/migrations/20261209163000_exclusive_acquisition_escrow.sql", "utf8"));

const app = "00000000-0000-4000-8000-000000000001";
const otherApp = "00000000-0000-4000-8000-000000000002";
const seller = "00000000-0000-4000-8000-000000000003";
const otherSeller = "00000000-0000-4000-8000-000000000004";
const deal1 = "00000000-0000-4000-8000-000000000011";
const deal2 = "00000000-0000-4000-8000-000000000012";
const deal3 = "00000000-0000-4000-8000-000000000013";
const deal4 = "00000000-0000-4000-8000-000000000014";
await db.query("insert into rocket_deals values ($1,$5,$6),($2,$5,$6),($3,$7,$6),($4,$5,$8)",
  [deal1, deal2, deal3, deal4, app, seller, otherApp, otherSeller]);
await db.query("insert into rocket_deal_events values ($1,'accepted')", [deal1]);
await db.query("insert into rocket_deal_financials values ($1,'awaiting_escrow')", [deal1]);
await assert.rejects(db.query("insert into rocket_deal_events values ($1,'accepted')", [deal2]),
  /another acquisition of this app is already accepted/i);
await db.query("insert into rocket_deal_events values ($1,'accepted'),($2,'accepted')", [deal3,deal4]);

// A cancelled deal can be replaced, but an existing provider attempt still
// blocks a second one until its terminal status is confirmed.
await db.query("update rocket_deal_financials set transaction_status='cancelled' where deal_id=$1", [deal1]);
await db.query("insert into rocket_deal_events values ($1,'accepted')", [deal2]);
await db.query("insert into rocket_deal_escrow values ($1,'awaiting_payment')", [deal1]);
await assert.rejects(db.query("insert into rocket_deal_escrow values ($1,'awaiting_payment')", [deal2]),
  /another acquisition of this app already has escrow/i);
await db.query("update rocket_deal_escrow set provider_status='cancelled' where deal_id=$1", [deal1]);
await db.query("insert into rocket_deal_escrow values ($1,'awaiting_payment')", [deal2]);

await db.query("insert into rocket_acquisition_listings(app_id,seller_user_id,status,review_status,asking_price_cents,approved_at) values ($1,$2,'for_sale','approved',7900000,now())", [app,seller]);
await db.query("update rocket_deal_escrow set provider_status='completed' where deal_id=$1", [deal2]);
const listing = (await db.query("select status,review_status,asking_price_cents,approved_at from rocket_acquisition_listings where app_id=$1", [app])).rows[0];
assert.deepEqual(listing, { status:"not_for_sale", review_status:"pending", asking_price_cents:null, approved_at:null });
console.log("PASS: one accepted acquisition and escrow per app/seller; terminal cancellation releases escrow; completed sale closes listing");
