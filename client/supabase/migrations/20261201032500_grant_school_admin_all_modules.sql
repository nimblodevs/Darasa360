update public.roles
set permissions = permissions || '["cocurricular"]'::jsonb
where name = 'School Administrator'
  and is_system = true
  and not (permissions ? 'cocurricular');

update public.roles
set permissions = permissions || '["finance"]'::jsonb
where name = 'School Administrator'
  and is_system = true
  and not (permissions ? 'finance');

update public.roles
set permissions = permissions || '["boarding"]'::jsonb
where name = 'School Administrator'
  and is_system = true
  and not (permissions ? 'boarding');

notify pgrst, 'reload schema';
