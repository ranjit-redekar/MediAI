-- Manual and approved bookings share the same collision checks and read model.
create unique index one_doctor_time on private.clinical_entries(ws,(body->>'doctorId'),(body->>'date'),(body->>'time'))
  where entity='appointments' and body->>'status'='Scheduled';
create unique index one_patient_time on private.clinical_entries(ws,patient,(body->>'date'),(body->>'time'))
  where entity='appointments' and body->>'status'='Scheduled';
create function private.mirror_appointment() returns trigger language plpgsql set search_path='' as $$
declare
  a public.ai_actions;
  k text := 'A-'||new.id;
begin
  if tg_op='INSERT' then
    select * into strict a from public.ai_actions where id=new.action_id and workspace_id=new.workspace_id;
    insert into private.clinical_entries(ws,entity,key,body,patient,action_id)
      values(new.workspace_id,'appointments',k,a.booking||jsonb_build_object('id',k,
        'patientId',new.patient_id,'patientName',a.patient_name,'notes',a.detail,'type','In-Person','status','Scheduled'),
        new.patient_id,new.action_id);
  elsif new.cancelled_at is not null then
    delete from private.clinical_entries where ws=new.workspace_id and entity='appointments' and key=k
      and body->>'status'='Scheduled' and not exists(select 1 from private.clinical_entries v where
        v.ws=new.workspace_id and v.entity='visits' and v.key='V-'||k);
    if not found then raise exception 'The visit is already in progress.'; end if;
  end if;
  return new;
end;
$$;
create trigger mirror_appointment after insert or update of cancelled_at on public.appointments
  for each row execute function private.mirror_appointment();

-- Preserve active bookings made before the shared calendar was introduced.
insert into private.clinical_entries(ws,entity,key,body,patient,action_id)
select b.workspace_id,'appointments','A-'||b.id,a.booking||jsonb_build_object(
  'id','A-'||b.id,'patientId',b.patient_id,'patientName',a.patient_name,
  'notes',a.detail,'type','In-Person','status','Scheduled'),b.patient_id,b.action_id
from public.appointments b join public.ai_actions a on a.id=b.action_id and a.workspace_id=b.workspace_id
where b.cancelled_at is null;

create or replace function public.booking_options(ws uuid, patient uuid)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select private.slot_payload(s, w.time_zone)
  from public.appointment_slots s join public.workspaces w on w.id = s.workspace_id
  where s.workspace_id = ws and s.available and s.starts_at > now()
    and extract(minute from s.starts_at at time zone w.time_zone) in (0,30)
    and extract(second from s.starts_at) = 0
    and not exists (select 1 from public.appointments a where a.workspace_id = ws
      and a.cancelled_at is null and (a.slot_id = s.id or (a.patient_id = patient and a.starts_at = s.starts_at)))
    and not exists (select 1 from private.clinical_entries e
      where e.ws=$1 and e.entity='appointments' and e.body->>'status'='Scheduled'
        and (e.patient=$2 or e.body->>'doctorId'=s.doctor_id::text)
        and e.body->>'date'=to_char(s.starts_at at time zone w.time_zone,'YYYY-MM-DD')
        and e.body->>'time'=to_char(s.starts_at at time zone w.time_zone,'HH24:MI'))
  order by s.starts_at, s.id limit 100;
$$;

create function public.clinical_snapshot(hospital uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  staff_role public.app_role;
  own uuid;
  data jsonb;
  people jsonb;
begin
  select role into staff_role from public.workspace_members where workspace_id=hospital and user_id=auth.uid();
  if not found then raise exception 'Membership required.' using errcode='42501'; end if;
  if staff_role='patient' then
    select patient_id into own from public.patient_accounts where workspace_id=hospital and user_id=auth.uid();
    if own is null then return '{}'::jsonb; end if;
  end if;

  select coalesce(jsonb_object_agg(entity,items),'{}'::jsonb) into data from (
    select entity,jsonb_agg(case
      when own is not null and entity='labs' and (body->>'awaitingReview' is distinct from 'false'
        or nullif(body->>'reviewedBy','') is null or body->>'status'<>'Completed')
        then body - array['results','patientNote','criticalCalledAt','criticalCalledBy','reviewedBy']
      when own is not null and entity='appointments' then body - 'notes'
      else body end order by changed_at desc) items
    from private.clinical_entries where ws=hospital and (
      (own is not null and patient=own and entity in ('appointments','labs','bills'))
      or (own is null and (
        entity in ('doctors','appointments')
        or (entity='medicines' and staff_role in ('admin','doctor','assistant-doctor','pharmacist','nurse'))
        or (entity='bills' and staff_role in ('admin','receptionist'))
        or (entity='labs' and staff_role in ('admin','doctor','assistant-doctor','lab-technician','nurse'))
        or (entity='visits' and staff_role not in ('lab-technician') and
          body->>'visitDate'=private.hospital_today(hospital)::text)
      )))
    group by entity
  ) rows_by_kind;

  select coalesce(jsonb_agg(jsonb_build_object('age',0,'gender','Other','status','Active','phone','','email','',
    'address','','registrationDate','','lastVisit','','bloodGroup','') ||
    case when own is not null then '{}'::jsonb else coalesce(e.body,'{}'::jsonb) end ||
    jsonb_build_object('id',p.id,'name',p.full_name,'medicalHistory',coalesce((
      select jsonb_agg(case when own is null then r.body else jsonb_build_object('medications',r.body->'medications') end
        order by r.changed_at desc) from private.clinical_entries r where r.ws=hospital and r.patient=p.id
        and r.entity='records' and staff_role in ('doctor','assistant-doctor','admin','patient','nurse','pharmacist')
    ),'[]'::jsonb)) order by p.full_name),'[]'::jsonb) into people
    from public.patients p left join private.clinical_entries e on e.ws=hospital and e.entity='patients' and e.patient=p.id
    where p.workspace_id=hospital and (own is null or p.id=own);
  return data || jsonb_build_object('patients',people,'today',private.hospital_today(hospital));
end;
$$;
revoke all on function public.clinical_snapshot(uuid) from public,anon;
grant execute on function public.clinical_snapshot(uuid) to authenticated;
