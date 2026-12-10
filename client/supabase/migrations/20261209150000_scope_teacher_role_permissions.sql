-- Scope teacher role permissions strictly to Teacher Dashboard, Teacher Portal,
-- Library self-borrowing, and Reports.

update public.roles
set permissions = '["dashboard", "library:view"]'::jsonb
where name in ('Subject Teacher', 'Class Teacher');

notify pgrst, 'reload schema';
