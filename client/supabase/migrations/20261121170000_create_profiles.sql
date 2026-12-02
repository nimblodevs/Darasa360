create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  tenant_id uuid,
  email text not null,
  first_name text not null default '',
  last_name text not null default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_email_lower_uidx
  on public.profiles (lower(email));
create index if not exists profiles_tenant_id_idx
  on public.profiles (tenant_id);

create or replace function private.is_tenant_admin(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles as profile
    where profile.id = (select auth.uid())
      and profile.tenant_id = p_tenant_id
      and profile.role = 'admin'
      and profile.is_active
  );
$function$;

revoke all on function private.is_tenant_admin(uuid) from public, anon;
grant execute on function private.is_tenant_admin(uuid) to authenticated, service_role;

create or replace function public.sync_auth_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.email is not null then
    insert into public.profiles (id, email, first_name, last_name)
    values (
      new.id,
      new.email,
      coalesce(new.raw_user_meta_data ->> 'first_name', ''),
      coalesce(new.raw_user_meta_data ->> 'last_name', '')
    )
    on conflict (id) do update
      set email = excluded.email,
          updated_at = now();
  end if;

  return new;
end;
$function$;

drop trigger if exists on_auth_user_profile_created on auth.users;
create trigger on_auth_user_profile_created
after insert on auth.users
for each row execute function public.sync_auth_user_profile();

insert into public.profiles (id, email, first_name, last_name)
select
  id,
  email,
  coalesce(raw_user_meta_data ->> 'first_name', ''),
  coalesce(raw_user_meta_data ->> 'last_name', '')
from auth.users
where email is not null
on conflict (id) do nothing;

create or replace function public.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if old.id = (select auth.uid())
    and not private.is_tenant_admin(old.tenant_id)
    and (
      new.id is distinct from old.id
      or new.tenant_id is distinct from old.tenant_id
      or new.email is distinct from old.email
      or new.first_name is distinct from old.first_name
      or new.last_name is distinct from old.last_name
      or new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or new.created_at is distinct from old.created_at
    )
  then
    raise exception 'Users may only update their own last login timestamp';
  end if;

  new.updated_at = now();
  return new;
end;
$function$;

drop trigger if exists profiles_guard_update on public.profiles;
create trigger profiles_guard_update
before update on public.profiles
for each row execute function public.guard_profile_update();

alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated;
grant select, update on table public.profiles to authenticated;
grant all on table public.profiles to service_role;

drop policy if exists profiles_read_self_or_tenant_admin on public.profiles;
create policy profiles_read_self_or_tenant_admin
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or private.is_tenant_admin(tenant_id)
);

drop policy if exists profiles_update_self_or_tenant_admin on public.profiles;
create policy profiles_update_self_or_tenant_admin
on public.profiles for update to authenticated
using (
  id = (select auth.uid())
  or private.is_tenant_admin(tenant_id)
)
with check (
  id = (select auth.uid())
  or private.is_tenant_admin(tenant_id)
);

notify pgrst, 'reload schema';
