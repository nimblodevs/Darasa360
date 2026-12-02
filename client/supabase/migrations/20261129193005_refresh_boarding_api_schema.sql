grant usage on schema public to authenticated, service_role;

grant select on
  public.boarding_settings,
  public.boarding_hostels,
  public.boarding_rooms,
  public.boarding_beds,
  public.boarding_profiles,
  public.boarding_bed_allocations,
  public.boarding_staff_assignments
to authenticated;

grant all on
  public.boarding_settings,
  public.boarding_hostels,
  public.boarding_rooms,
  public.boarding_beds,
  public.boarding_profiles,
  public.boarding_bed_allocations,
  public.boarding_staff_assignments
to service_role;

notify pgrst, 'reload config';
notify pgrst, 'reload schema';
