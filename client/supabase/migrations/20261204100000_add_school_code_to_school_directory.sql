-- Include school_code in school directory RPC

drop function if exists public.list_school_directory();

create or replace function public.list_school_directory()
returns table (
  school_id uuid,
  school_name text,
  school_code text,
  school_slug text,
  school_domain text,
  school_status text,
  ownership_type text,
  subscription_status text,
  subscription_tier text,
  trial_ends_at timestamptz,
  structure text,
  onboarded_at timestamptz,
  branch_count bigint,
  active_branch_count bigint,
  admin_count bigint,
  student_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not private.is_platform_admin() then
    raise exception 'Only platform administrators may view the school directory';
  end if;

  return query
  select
    tenant.id,
    tenant.name,
    nullif(tenant.settings ->> 'schoolCode', ''),
    tenant.slug,
    tenant.domain,
    tenant.status::text,
    nullif(
      coalesce(
        tenant.settings ->> 'ownershipType',
        tenant.settings -> 'ownerships' -> 0 ->> 'ownershipType'
      ),
      ''
    ),
    coalesce(
      sub.status,
      case when tenant.status = 'ACTIVE' then 'ACTIVE' else 'TRIALING' end
    ),
    sub.tier,
    coalesce(
      sub.current_period_end,
      nullif(tenant.settings ->> 'trial_ends_at', '')::timestamptz
    ),
    tenant.school_type,
    coalesce(
      nullif(tenant.settings ->> 'onboarded_at', '')::timestamptz,
      tenant.created_at
    ),
    (select count(*) from public.branches branch where branch.tenant_id = tenant.id),
    (select count(*) from public.branches branch
      where branch.tenant_id = tenant.id and branch.is_active),
    (select count(*) from public.profiles profile
      where profile.tenant_id = tenant.id and profile.role = 'admin' and profile.is_active),
    (select count(*) from public.students student where student.tenant_id = tenant.id)
  from public.tenants tenant
  left join public.tenant_subscriptions sub on sub.tenant_id = tenant.id
  order by tenant.name;
end;
$function$;

revoke all on function public.list_school_directory() from public, anon;
grant execute on function public.list_school_directory() to authenticated, service_role;

notify pgrst, 'reload schema';
