-- Fix RLS evaluation on public.roles (and user_branch_roles) for platform
-- administrators without an active_tenant_id selected, non-platform profiles
-- with stale active_tenant_id values, and delegated roles using action tokens
-- (e.g. 'roles:add', 'roles:edit', '*') instead of bare module keys.

create or replace function private.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $function$
  select case
    when profile.is_platform_admin then coalesce(profile.active_tenant_id, profile.tenant_id)
    else profile.tenant_id
  end
  from public.profiles as profile
  where profile.id = (select auth.uid())
    and profile.is_active;
$function$;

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
      and profile.is_active
      and (
        profile.is_platform_admin
        or (
          profile.role = 'admin'
          and profile.tenant_id = p_tenant_id
        )
      )
  );
$function$;

create or replace function private.can_access_tenant(
  p_tenant_id uuid,
  p_module text,
  p_branch_id uuid default null
)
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
      and profile.is_active
      and (
        (
          profile.is_platform_admin
          and coalesce(profile.active_tenant_id, profile.tenant_id) = p_tenant_id
        )
        or (
          not profile.is_platform_admin
          and profile.tenant_id = p_tenant_id
          and (
            profile.role = 'admin'
            or exists (
              select 1
              from public.user_branch_roles as assignment
              join public.roles as assigned_role
                on assigned_role.tenant_id = assignment.tenant_id
               and assigned_role.id = assignment.role_id
              where assignment.tenant_id = p_tenant_id
                and assignment.user_id = profile.id
                and (
                  assigned_role.permissions ? p_module
                  or assigned_role.permissions ? '*'
                  or exists (
                    select 1
                    from jsonb_array_elements_text(assigned_role.permissions) as perm
                    where perm = p_module
                       or perm = '*'
                       or perm like p_module || ':%'
                  )
                )
                and (
                  (p_branch_id is null
                    and assigned_role.scope_level = 'TENANT'
                    and assignment.branch_id is null)
                  or
                  (p_branch_id is not null
                    and (
                      (assigned_role.scope_level = 'TENANT' and assignment.branch_id is null)
                      or assignment.branch_id = p_branch_id
                    ))
                )
            )
          )
        )
      )
  );
$function$;

create or replace function private.can_access_branch_membership(
  p_tenant_id uuid,
  p_branch_id uuid
)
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
      and profile.is_active
      and (
        (
          profile.is_platform_admin
          and coalesce(profile.active_tenant_id, profile.tenant_id) = p_tenant_id
        )
        or (
          not profile.is_platform_admin
          and profile.tenant_id = p_tenant_id
          and (
            profile.role = 'admin'
            or exists (
              select 1
              from public.user_branch_roles as assignment
              join public.roles as assigned_role
                on assigned_role.tenant_id = assignment.tenant_id
               and assigned_role.id = assignment.role_id
              where assignment.tenant_id = p_tenant_id
                and assignment.user_id = profile.id
                and (
                  (assigned_role.scope_level = 'TENANT' and assignment.branch_id is null)
                  or assignment.branch_id = p_branch_id
                )
            )
          )
        )
      )
  );
$function$;

revoke all on function private.current_tenant_id() from public, anon;
revoke all on function private.is_tenant_admin(uuid) from public, anon;
revoke all on function private.can_access_tenant(uuid, text, uuid) from public, anon;
revoke all on function private.can_access_branch_membership(uuid, uuid) from public, anon;
grant execute on function private.current_tenant_id() to authenticated, service_role;
grant execute on function private.is_tenant_admin(uuid) to authenticated, service_role;
grant execute on function private.can_access_tenant(uuid, text, uuid) to authenticated, service_role;
grant execute on function private.can_access_branch_membership(uuid, uuid) to authenticated, service_role;

drop policy if exists platform_admin_insert_roles on public.roles;
create policy platform_admin_insert_roles
on public.roles for insert to authenticated
with check (private.is_platform_admin());

drop policy if exists platform_admin_update_roles on public.roles;
create policy platform_admin_update_roles
on public.roles for update to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

drop policy if exists platform_admin_delete_roles on public.roles;
create policy platform_admin_delete_roles
on public.roles for delete to authenticated
using (private.is_platform_admin());

drop policy if exists platform_admin_insert_user_branch_roles on public.user_branch_roles;
create policy platform_admin_insert_user_branch_roles
on public.user_branch_roles for insert to authenticated
with check (private.is_platform_admin());

drop policy if exists platform_admin_update_user_branch_roles on public.user_branch_roles;
create policy platform_admin_update_user_branch_roles
on public.user_branch_roles for update to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

drop policy if exists platform_admin_delete_user_branch_roles on public.user_branch_roles;
create policy platform_admin_delete_user_branch_roles
on public.user_branch_roles for delete to authenticated
using (private.is_platform_admin());

notify pgrst, 'reload schema';
