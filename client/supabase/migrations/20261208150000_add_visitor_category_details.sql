-- Add category_details JSONB column to visitor_logs for category-specific gate intake metadata

alter table public.visitor_logs
  add column if not exists category_details jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';
