// Executes the migration in isolated PostgreSQL and checks its safety gates.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");

const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema app_graph; create schema extensions;
create schema sharing_private; create schema inbox_private; create schema seller_activation_private;
create schema cron; create schema net;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select 'service_role'::text$$;
create function public.is_rocket_admin() returns boolean language sql stable as $$select true$$;
create function extensions.gen_random_bytes(n integer) returns bytea language sql as $$
  select decode(substr(replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''),1,n*2),'hex')$$;
create function extensions.digest(value text, algorithm text) returns bytea language sql as $$select decode(md5(value),'hex')$$;
create function cron.schedule(name text, expression text, command text) returns integer language sql as $$select 1$$;
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer) returns bigint language sql as $$select 1::bigint$$;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
  deleted_at timestamptz, is_anonymous boolean default false, created_at timestamptz default now());
create table app_graph.apps(id uuid primary key, name text);
create table app_graph.valuation_funnel_events(event_id uuid primary key, session_id uuid,
  visitor_hash text, event_kind text, source text, campaign text, created_at timestamptz default now(),
  constraint valuation_funnel_events_source_check check (source is null or source in ('direct','other_referral')),
  constraint valuation_funnel_events_campaign_check check (campaign is null or campaign in ('none','valuation_card')));
create table public.app_claims(id uuid primary key, app_id uuid, user_id uuid, status text);
create table public.app_jobs(user_id uuid, status text, created_at timestamptz);
create table public.app_owners(app_id uuid primary key, user_id uuid, verification_level text,
  verified_at timestamptz, revoked_at timestamptz);
create table public.app_data_connections(app_id uuid, owner_user_id uuid, status text,
  created_at timestamptz, updated_at timestamptz);
create table public.app_revenue_connections(id uuid primary key, owner_user_id uuid, status text);
create table public.app_revenue_bindings(app_id uuid, owner_user_id uuid, connection_id uuid,
  created_at timestamptz, updated_at timestamptz);
create table public.app_verified_revenue_connections(id uuid primary key, owner_user_id uuid, status text);
create table public.app_verified_revenue_sources(app_id uuid, owner_user_id uuid, connection_id uuid,
  created_at timestamptz, updated_at timestamptz);
create table public.rocket_valuations(user_id uuid, app_id uuid, calculated_at timestamptz);
create table public.rocket_acquisition_listings(seller_user_id uuid, status text, updated_at timestamptz);
create table public.rocket_sell_listing_drafts(user_id uuid, draft jsonb);
create table public.rocket_outreach_suppressions(email text);
create table public.rocket_outreach_queue(recipient_email text, sent_at timestamptz);
create table sharing_private.email_queue(recipient text, kind text, sent_at timestamptz, created_at timestamptz);
create table inbox_private.email_queue(recipient_id uuid, sent_at timestamptz);
create table seller_activation_private.internal_recipients(user_id uuid primary key);
create table seller_activation_private.unsubscribe_tokens(token_hash text, user_id uuid);
create table seller_activation_private.control(singleton boolean primary key, mode text);
insert into seller_activation_private.control values(true,'disabled');
create table seller_activation_private.reminders(
  id uuid primary key default gen_random_uuid(), event_key text unique, kind text,
  user_id uuid, claim_id uuid, source_at timestamptz, dispatch_token text default repeat('c',64),
  unsubscribe_token text, unsubscribe_token_hash text, status text default 'queued',
  created_at timestamptz default now(), available_at timestamptz default now(),
  leased_until timestamptz, attempts integer default 0, sent_at timestamptz,
  resend_id text, delivered_at timestamptz, clicked_at timestamptz,
  bounced_at timestamptz, complained_at timestamptz, last_error text,
  constraint reminders_kind_check check(kind in ('seller_draft','domain_verification')));
create function seller_activation_private.is_eligible(kind text, user_id uuid, claim_id uuid,
  source_at timestamptz) returns boolean language sql as $$select false$$;
`);
await db.exec(readFileSync("supabase/migrations/20261213070447_founder_lifecycle_emails.sql", "utf8"));

const user = "11111111-1111-4111-8111-111111111111";
await db.query(`insert into auth.users(id,email,email_confirmed_at,created_at)
  values ($1,'founder@example.com',now(),now()-interval '15 days')`, [user]);
assert.equal((await db.query("select seller_activation_private.enqueue_lifecycle_emails() as n")).rows[0].n, 0);
await db.query("select set_config('test.uid',$1,false)", [user]);
await db.query("select public.set_founder_lifecycle_email_preference(true)");
await db.query("update seller_activation_private.lifecycle_control set mode='internal', cohort_after=now()-interval '1 day'");
await db.query("insert into seller_activation_private.internal_recipients(user_id) values ($1)", [user]);
assert.equal((await db.query("select seller_activation_private.enqueue_lifecycle_emails() as n")).rows[0].n, 0);
await db.query("update seller_activation_private.lifecycle_campaign_control set enabled=true");
assert.equal((await db.query("select seller_activation_private.enqueue_lifecycle_emails() as n")).rows[0].n, 1);
assert.equal((await db.query("select seller_activation_private.enqueue_lifecycle_emails() as n")).rows[0].n, 0);
const queued = (await db.query("select id, dispatch_token, unsubscribe_token from seller_activation_private.reminders")).rows[0];
assert.ok(queued);
await db.query("insert into public.app_jobs(user_id,status,created_at) values ($1,'queued',now())", [user]);
assert.equal((await db.query("select public.lease_seller_reminder($1,$2) as job", [queued.id, queued.dispatch_token])).rows[0].job, null);
assert.equal((await db.query("select status from seller_activation_private.reminders where id=$1", [queued.id])).rows[0].status, "skipped");
assert.equal((await db.query("select public.unsubscribe_founder_lifecycle_emails($1) as done", [queued.unsubscribe_token])).rows[0].done, true);
assert.equal((await db.query("select enabled from public.founder_lifecycle_email_preferences where user_id=$1", [user])).rows[0].enabled, false);
assert.equal((await db.query("select mode from seller_activation_private.lifecycle_control")).rows[0].mode, "internal");

const claimedUser = "22222222-2222-4222-8222-222222222222";
const verifiedUser = "33333333-3333-4333-8333-333333333333";
const valuedUser = "44444444-4444-4444-8444-444444444444";
const claimedApp = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const verifiedApp = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
for (const [id, email] of [[claimedUser, "claimed@example.com"], [verifiedUser, "verified@example.com"], [valuedUser, "valued@example.com"]]) {
  await db.query("insert into auth.users(id,email,email_confirmed_at,created_at) values ($1,$2,now(),now()-interval '10 days')", [id, email]);
  await db.query("insert into public.founder_lifecycle_email_preferences(user_id,enabled,enabled_at) values ($1,true,now())", [id]);
  await db.query("insert into seller_activation_private.internal_recipients(user_id) values ($1)", [id]);
}
await db.query("insert into app_graph.apps(id,name) values ($1,'Claimed'),($2,'Verified')", [claimedApp, verifiedApp]);
await db.query("insert into public.app_owners(app_id,user_id,verification_level,verified_at) values ($1,$2,'claimed',now()-interval '3 days'),($3,$4,'domain_verified',now()-interval '8 days')", [claimedApp, claimedUser, verifiedApp, verifiedUser]);
const eligible = async (kind, who, app, source) => (await db.query(
  "select seller_activation_private.is_lifecycle_eligible($1,$2,$3,$4) as yes", [kind, who, app, source])).rows[0].yes;
const claimedAt = (await db.query("select verified_at from public.app_owners where app_id=$1", [claimedApp])).rows[0].verified_at;
const verifiedAt = (await db.query("select verified_at from public.app_owners where app_id=$1", [verifiedApp])).rows[0].verified_at;
assert.equal(await eligible("unverified_domain", claimedUser, claimedApp, claimedAt), true);
assert.equal(await eligible("no_revenue", verifiedUser, verifiedApp, verifiedAt), true);
assert.equal(await eligible("no_traffic", verifiedUser, verifiedApp, verifiedAt), true);
await db.query("update seller_activation_private.lifecycle_control set daily_limit=100,hourly_limit=20");
assert.equal((await db.query("select seller_activation_private.enqueue_lifecycle_emails() as n")).rows[0].n, 2);
assert.equal((await db.query("select count(*)::integer as n from seller_activation_private.reminders where user_id=$1 and status='queued'", [verifiedUser])).rows[0].n, 1);
await db.query("update seller_activation_private.reminders set status='skipped' where user_id in ($1,$2)", [claimedUser, verifiedUser]);
await db.query("insert into public.app_data_connections(app_id,owner_user_id,status,created_at,updated_at) values($1,$2,'active',now(),now())", [verifiedApp, verifiedUser]);
assert.equal(await eligible("no_traffic", verifiedUser, verifiedApp, verifiedAt), false);
const revenueConnection = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
await db.query("insert into public.app_revenue_connections(id,owner_user_id,status) values($1,$2,'active')", [revenueConnection, verifiedUser]);
await db.query("insert into public.app_revenue_bindings(app_id,owner_user_id,connection_id,created_at,updated_at) values($1,$2,$3,now(),now())", [verifiedApp, verifiedUser, revenueConnection]);
assert.equal(await eligible("no_revenue", verifiedUser, verifiedApp, verifiedAt), false);
await db.query("update public.app_revenue_connections set status='disconnected' where id=$1", [revenueConnection]);
assert.equal(await eligible("no_revenue", verifiedUser, verifiedApp, verifiedAt), true);
await db.query("update public.app_owners set verification_level='domain_verified' where app_id=$1", [claimedApp]);
assert.equal(await eligible("unverified_domain", claimedUser, claimedApp, claimedAt), false);
await db.query("insert into public.rocket_valuations(user_id,calculated_at) values ($1,now()-interval '2 days')", [valuedUser]);
const valuationAt = (await db.query("select calculated_at from public.rocket_valuations where user_id=$1", [valuedUser])).rows[0].calculated_at;
assert.equal(await eligible("valuation_no_listing", valuedUser, null, valuationAt), true);
await db.query("insert into public.rocket_acquisition_listings(seller_user_id,status,updated_at) values ($1,'for_sale',now())", [valuedUser]);
assert.equal(await eligible("valuation_no_listing", valuedUser, null, valuationAt), false);
await db.query("update seller_activation_private.lifecycle_control set mode='production',production_approved_at=null");
assert.equal(await eligible("no_claimed_app", user, null, (await db.query("select created_at from auth.users where id=$1",[user])).rows[0].created_at), false);

await db.query("select set_config('test.uid',$1,false)", [claimedUser]);
await db.exec("set role authenticated");
assert.equal((await db.query("select count(*)::integer as n from public.founder_lifecycle_email_preferences")).rows[0].n, 1);
await db.exec("reset role");
const metrics = (await db.query("select public.rocket_admin_founder_lifecycle_email_metrics() as data")).rows[0].data;
assert.equal(metrics.mode, "production");
assert.equal(metrics.sent, 0);
assert.ok(metrics.by_kind.no_claimed_app);
const sellerSession = "66666666-6666-4666-8666-666666666666";
assert.equal((await db.query("select public.record_rocket_seller_event($1,$2,$3,$4,$5,$6) as recorded",
  ["55555555-5555-4555-8555-555555555555", sellerSession, "a".repeat(64), "valuation_page_viewed", "lifecycle_email", "founder_valuation_no_listing"])).rows[0].recorded, true);
assert.equal((await db.query("select public.record_rocket_seller_event($1,$2,$3,$4,$5,$6) as recorded",
  ["77777777-7777-4777-8777-777777777777", sellerSession, "a".repeat(64), "valuation_page_viewed", "lifecycle_email", "founder_valuation_no_listing"])).rows[0].recorded, false);
console.log("PASS: disabled/approval gates, opt-in, deduplication, cancellation, all five predicates, unsubscribe, owner-only preference RLS");
