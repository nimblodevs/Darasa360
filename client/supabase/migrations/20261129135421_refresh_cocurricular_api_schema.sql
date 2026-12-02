grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on
  public.activities,
  public.activity_terms,
  public.activity_staff,
  public.activity_memberships,
  public.activity_sessions,
  public.activity_session_attendance,
  public.activity_events,
  public.activity_event_participants,
  public.activity_achievements
to authenticated;

grant all on
  public.activities,
  public.activity_terms,
  public.activity_staff,
  public.activity_memberships,
  public.activity_sessions,
  public.activity_session_attendance,
  public.activity_events,
  public.activity_event_participants,
  public.activity_achievements
to service_role;

notify pgrst, 'reload config';
notify pgrst, 'reload schema';
