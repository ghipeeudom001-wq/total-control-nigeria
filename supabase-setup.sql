-- Run in Supabase SQL Editor after replacing the bootstrap email.
create extension if not exists pgcrypto;
create table if not exists public.admin_users(id uuid primary key default gen_random_uuid(),email text not null unique check(email=lower(email)),role text not null default 'admin' check(role in ('owner','admin','viewer')),active boolean not null default true,created_at timestamptz not null default now());
create table if not exists public.page_views(id bigint generated always as identity primary key,visitor_id text,path text not null,referrer text,created_at timestamptz not null default now());
create table if not exists public.project_enquiries(id uuid primary key default gen_random_uuid(),name text not null,email text not null,phone text,organisation text,service text,message text not null,status text not null default 'new' check(status in ('new','contacted','in_progress','closed')),created_at timestamptz not null default now());
create table if not exists public.admin_activity(id bigint generated always as identity primary key,actor_email text not null,action text not null,details jsonb not null default '{}'::jsonb,created_at timestamptz not null default now());
alter table public.admin_users enable row level security;alter table public.page_views enable row level security;alter table public.project_enquiries enable row level security;alter table public.admin_activity enable row level security;
create or replace function public.is_company_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.admin_users a where a.email=lower(coalesce(auth.jwt()->>'email','')) and a.active=true); $$;
create or replace function public.is_company_owner() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.admin_users a where a.email=lower(coalesce(auth.jwt()->>'email','')) and a.active=true and a.role='owner'); $$;
drop policy if exists "admin read self or owner" on public.admin_users;create policy "admin read self or owner" on public.admin_users for select to authenticated using(lower(email)=lower(coalesce(auth.jwt()->>'email','')) or public.is_company_owner());
drop policy if exists "owner manages allowlist" on public.admin_users;create policy "owner manages allowlist" on public.admin_users for all to authenticated using(public.is_company_owner()) with check(public.is_company_owner());
drop policy if exists "public records page views" on public.page_views;create policy "public records page views" on public.page_views for insert to anon,authenticated with check(length(path) between 1 and 500 and (visitor_id is null or length(visitor_id)<=100));
drop policy if exists "admin reads page views" on public.page_views;create policy "admin reads page views" on public.page_views for select to authenticated using(public.is_company_admin());
drop policy if exists "public submits enquiries" on public.project_enquiries;create policy "public submits enquiries" on public.project_enquiries for insert to anon,authenticated with check(length(name) between 1 and 160 and length(email) between 3 and 254 and length(message) between 1 and 8000);
drop policy if exists "admin reads enquiries" on public.project_enquiries;create policy "admin reads enquiries" on public.project_enquiries for select to authenticated using(public.is_company_admin());
drop policy if exists "admin updates enquiries" on public.project_enquiries;create policy "admin updates enquiries" on public.project_enquiries for update to authenticated using(public.is_company_admin()) with check(public.is_company_admin());
drop policy if exists "admin reads activity" on public.admin_activity;create policy "admin reads activity" on public.admin_activity for select to authenticated using(public.is_company_admin());
drop policy if exists "admin writes activity" on public.admin_activity;create policy "admin writes activity" on public.admin_activity for insert to authenticated with check(public.is_company_admin() and lower(actor_email)=lower(coalesce(auth.jwt()->>'email','')));
grant usage on schema public to anon,authenticated;grant insert on public.page_views,public.project_enquiries to anon,authenticated;grant select,insert,update,delete on public.admin_users to authenticated;grant select on public.page_views,public.project_enquiries,public.admin_activity to authenticated;grant update on public.project_enquiries to authenticated;grant insert on public.admin_activity to authenticated;grant usage,select on all sequences in schema public to anon,authenticated;
-- Bootstrap the first owner. Replace with the real email before running.
insert into public.admin_users(email,role,active) values('REPLACE-WITH-OWNER-EMAIL@example.com','owner',true) on conflict(email) do update set role='owner',active=true;

-- Role-aware write permissions: viewers can read dashboards but cannot edit enquiries.
create or replace function public.is_company_editor()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.admin_users a where a.email=lower(coalesce(auth.jwt()->>'email','')) and a.active=true and a.role in ('owner','admin')); $$;
drop policy if exists "admin updates enquiries" on public.project_enquiries;
create policy "editors update enquiries" on public.project_enquiries for update to authenticated
using(public.is_company_editor()) with check(public.is_company_editor());
