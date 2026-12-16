-- Only an invalidation counter travels over Realtime.
create table public.workspace_updates (
 workspace_id uuid primary key references public.workspaces on delete cascade,
 revision bigint not null default 1
);
alter table public.workspace_updates enable row level security;
revoke all on public.workspace_updates from public,anon,authenticated;
grant select on public.workspace_updates to authenticated;
create policy staff_updates on public.workspace_updates for select to authenticated using(private.is_staff(workspace_id));
do $$ begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
  alter publication supabase_realtime add table public.workspace_updates;
 end if;
end $$;
create function private.signal_change() returns trigger language plpgsql security definer set search_path='' as $$
declare hospital uuid;
begin
 hospital:=coalesce(to_jsonb(new)->>tg_argv[0],to_jsonb(old)->>tg_argv[0])::uuid;
 insert into public.workspace_updates(workspace_id) select id from public.workspaces where id=hospital
 on conflict(workspace_id) do update set revision=public.workspace_updates.revision+1;
 return null;
end $$;
revoke all on function private.signal_change() from public,anon,authenticated;
create trigger notify_records after insert or update or delete on private.clinical_entries for each row execute function private.signal_change('ws');
create trigger notify_actions after insert or update or delete on public.ai_actions for each row execute function private.signal_change('workspace_id');

create table private.beds(
 ws uuid references public.workspaces on delete cascade,
 label text check(length(btrim(label)) between 1 and 40),
 status text not null check(status in ('Available','Occupied','Cleaning','Maintenance')),
 patient uuid, version int not null default 1,
 primary key(ws,label), unique(ws,patient),
 check((status='Occupied')=(patient is not null)),
 foreign key(ws,patient) references public.patients(workspace_id,id)
);
create trigger notify_beds after insert or update or delete on private.beds for each row execute function private.signal_change('ws');
create function public.change_bed(hospital uuid, bed text, expected int, target text, person uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.workspace_members where workspace_id=hospital and user_id=auth.uid() and role in ('admin','nurse')) then raise exception 'Bed permission required'; end if;
 if expected=0 and target='Available' then
  insert into private.beds(ws,label,status) values(hospital,bed,target);
 else
  update private.beds set status=target,patient=person,version=version+1 where ws=hospital and label=bed and version=expected and (
   (status='Available' and target in ('Occupied','Maintenance','Cleaning')) or
   (status='Occupied' and target='Cleaning') or
   (status in ('Cleaning','Maintenance') and target='Available'));
  if not found then raise exception 'Bed changed. Refresh and review.'; end if;
 end if;
 insert into private.clinical_audit(ws,entity,key,actor,operation) values(hospital,'bed',bed,auth.uid(),target);
end $$;

-- Provisioned only by trusted staff outside the client after authorization.
create table public.family_access(
 workspace_id uuid, caregiver uuid, dependent uuid, expires_at timestamptz not null,
 primary key(workspace_id,caregiver,dependent),
 foreign key(workspace_id,caregiver) references public.patient_accounts(workspace_id,user_id) on delete cascade,
 foreign key(workspace_id,dependent) references public.patients(workspace_id,id) on delete cascade
);
alter table public.family_access enable row level security;
revoke all on public.family_access from public,anon,authenticated;
grant select,insert,update,delete on public.family_access to service_role;
create table private.visit_requests(
 ws uuid, booking text, patient uuid not null, request text check(request in ('Cancel','Reschedule')) not null,
 primary key(ws,booking), foreign key(ws,patient) references public.patients(workspace_id,id) on delete cascade
);
revoke all on private.beds,private.visit_requests from public,anon,authenticated;
create trigger notify_requests after insert or update or delete on private.visit_requests for each row execute function private.signal_change('ws');
create function public.visit_request(hospital uuid, appointment text, choice text)
returns void language plpgsql security definer set search_path='' as $$
declare who uuid;
begin
 if choice='Reviewed' and exists(select from public.workspace_members where workspace_id=hospital and user_id=auth.uid() and role in ('admin','receptionist')) then
  delete from private.visit_requests where ws=hospital and booking=appointment;
  if not found then raise exception 'Request no longer open'; end if;
 else
  select a.patient_id into who from public.patient_accounts a join public.workspace_members m using(workspace_id,user_id)
   where a.workspace_id=hospital and a.user_id=auth.uid() and m.role='patient';
  perform from private.clinical_entries where ws=hospital and entity='appointments' and patient=who and key=appointment
    and body->>'status'='Scheduled' and body->>'date'>=private.hospital_today(hospital)::text for share;
  if not found then raise exception 'Booking unavailable'; end if;
  insert into private.visit_requests values(hospital,appointment,who,choice);
 end if;
 insert into private.clinical_audit(ws,entity,key,actor,operation) values(hospital,'request',appointment,auth.uid(),choice);
end $$;

create function public.operations(hospital uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.app_role; result jsonb:='{}'; own uuid;
begin
 select role into strict r from public.workspace_members where workspace_id=hospital and user_id=auth.uid();
 if r in ('admin','doctor','assistant-doctor','nurse') then
  result:=result||jsonb_build_object('beds',(select jsonb_agg(to_jsonb(b)-'ws' order by label) from private.beds b where ws=hospital));
 end if;
 if r='patient' then
  select patient_id into own from public.patient_accounts where workspace_id=hospital and user_id=auth.uid();
  if own is null then return '{}'; end if;
  result:=result||jsonb_build_object('family',(select jsonb_agg(jsonb_build_object('name',p.full_name,'expires',f.expires_at,
   'appointments',(select jsonb_agg(jsonb_build_object('date',body->>'date','time',body->>'time','doctor',body->>'doctorName') order by body->>'date',body->>'time')
    from private.clinical_entries where ws=hospital and entity='appointments' and patient=f.dependent
     and body->>'status'='Scheduled' and body->>'date'>=private.hospital_today(hospital)::text)))
   from public.family_access f join public.patients p on p.workspace_id=f.workspace_id and p.id=f.dependent
   where f.workspace_id=hospital and f.caregiver=auth.uid() and f.expires_at>now()));
 end if;
 if r in ('admin','receptionist','patient') then
  result:=result||jsonb_build_object('requests',(select jsonb_agg(to_jsonb(v)-'ws') from private.visit_requests v where ws=hospital and (r<>'patient' or patient=own)));
 end if;
 if r='admin' then
  result:=result||jsonb_build_object('audit',(select jsonb_agg(to_jsonb(a)) from (
   select entity,key,actor,operation,occurred_at from private.clinical_audit where ws=hospital union all
   select 'approval',action_id::text,actor_id,status::text,created_at from public.ai_action_log where workspace_id=hospital order by occurred_at desc limit 100) a));
 end if;
 return result;
end $$;
revoke all on function public.operations(uuid),public.change_bed(uuid,text,int,text,uuid),public.visit_request(uuid,text,text) from public,anon;
grant execute on function public.operations(uuid),public.change_bed(uuid,text,int,text,uuid),public.visit_request(uuid,text,text) to authenticated;

create function public.reserve_report(hospital uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not private.is_staff(hospital) then return false; end if;
 perform pg_advisory_xact_lock(hashtext(hospital::text));
 if (select count(*) from private.clinical_audit where ws=hospital and entity='report' and occurred_at>now()-interval '1 hour')>=30 then return false; end if;
 insert into private.clinical_audit(ws,entity,key,actor,operation) values(hospital,'report','shift',auth.uid(),'REQUEST');
 return true;
end $$;
revoke all on function public.reserve_report(uuid) from public,anon;
grant execute on function public.reserve_report(uuid) to authenticated;
