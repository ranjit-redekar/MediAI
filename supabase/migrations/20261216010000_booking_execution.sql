-- Slots are supplied by the hospital. Times shown in the calendar are local
-- to the workspace. Store the instant separately for conflict and expiry checks.
alter table public.workspaces add column time_zone text not null default 'UTC';

create table public.appointment_slots (
  workspace_id uuid not null references public.workspaces on delete cascade,
  id uuid not null default gen_random_uuid(),
  doctor_id text not null check (btrim(doctor_id) <> ''),
  doctor_name text not null check (btrim(doctor_name) <> ''),
  specialty text not null check (btrim(specialty) <> ''),
  starts_at timestamptz not null,
  available boolean not null default true,
  primary key (workspace_id, id),
  unique (workspace_id, doctor_id, starts_at)
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  action_id uuid not null references public.ai_actions(id),
  patient_id uuid not null,
  slot_id uuid not null,
  starts_at timestamptz not null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  foreign key (workspace_id, patient_id) references public.patients,
  foreign key (workspace_id, slot_id) references public.appointment_slots
);
create unique index active_booking_action on public.appointments(action_id) where cancelled_at is null;
create unique index active_booking_slot on public.appointments(workspace_id, slot_id) where cancelled_at is null;
create unique index active_booking_patient on public.appointments(workspace_id, patient_id, starts_at) where cancelled_at is null;

alter table public.appointment_slots enable row level security;
alter table public.appointments enable row level security;
revoke all on public.appointment_slots, public.appointments from public, anon, authenticated;
grant select on public.appointments to authenticated;
revoke update on public.appointment_slots from service_role;
grant select, insert, update (available), delete on public.appointment_slots to service_role;
grant select on public.appointments to service_role;
create policy "staff read appointments" on public.appointments for select to authenticated
  using (private.is_staff(workspace_id));
create policy "drafting staff read patient profiles" on public.patients for select to authenticated
  using (exists (select 1 from public.workspace_members m where m.workspace_id = patients.workspace_id
    and m.user_id = (select auth.uid()) and m.role in ('doctor','assistant-doctor','admin')));

-- Generate the same immutable review payload at drafting and at approval.
create function private.slot_payload(s public.appointment_slots, tz_name text)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('slotId', s.id, 'doctorId', s.doctor_id, 'doctorName', s.doctor_name,
    'specialty', s.specialty, 'date', to_char(s.starts_at at time zone tz_name, 'YYYY-MM-DD'),
    'time', to_char(s.starts_at at time zone tz_name, 'HH24:MI'), 'timeZone', tz_name);
$$;

create function public.booking_options(ws uuid, patient uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select private.slot_payload(s, w.time_zone)
  from public.appointment_slots s join public.workspaces w on w.id = s.workspace_id
  where s.workspace_id = ws and s.available and s.starts_at > now()
    and extract(minute from s.starts_at at time zone w.time_zone) in (0,30)
    and extract(second from s.starts_at) = 0
    and not exists (select 1 from public.appointments a where a.workspace_id = ws
      and a.cancelled_at is null and (a.slot_id = s.id or (a.patient_id = patient and a.starts_at = s.starts_at)))
  order by s.starts_at, s.id limit 100;
$$;
revoke all on function public.booking_options(uuid,uuid) from public, anon, authenticated;
grant execute on function public.booking_options(uuid,uuid) to service_role;

-- decide_action already locks the draft, checks roles and undo time, and logs
-- the decision. A trigger failure rolls that entire transaction back.
create function private.execute_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  slot public.appointment_slots;
  tz text;
begin
  if new.status = 'approved' then
    select * into slot from public.appointment_slots s
      where s.workspace_id = new.workspace_id and s.id = (new.booking->>'slotId')::uuid
      for update;
    if not found or not slot.available or slot.starts_at <= clock_timestamp() then
      raise exception 'Slot unavailable. Request a new booking draft.';
    end if;
    select time_zone into tz from public.workspaces where id = new.workspace_id;
    if new.booking is distinct from private.slot_payload(slot, tz)
       or extract(minute from slot.starts_at at time zone tz) not in (0,30)
       or extract(second from slot.starts_at) <> 0
       or new.detail is distinct from old.detail then
      raise exception 'Booking details changed. Request a new draft.';
    end if;
    if not exists (select 1 from public.patients p where p.workspace_id = new.workspace_id
      and p.id = new.patient_ref::uuid and p.full_name = new.patient_name) then
      raise exception 'Patient details changed. Request a new draft.';
    end if;
    insert into public.appointments(workspace_id, action_id, patient_id, slot_id, starts_at)
      values (new.workspace_id, new.id, new.patient_ref::uuid, slot.id, slot.starts_at);
  elsif old.status = 'approved' and new.status = 'pending' then
    update public.appointments set cancelled_at = now()
      where action_id = new.id and workspace_id = new.workspace_id and cancelled_at is null and starts_at > now();
    if not found then raise exception 'This appointment cannot be undone.'; end if;
  end if;
  return new;
exception when unique_violation then
  raise exception 'Doctor or patient already booked at this time. Request a new draft.';
end;
$$;
create trigger execute_booking after update of status on public.ai_actions
  for each row when (new.kind in ('appointment','referral') and old.status <> new.status)
  execute function private.execute_booking();
