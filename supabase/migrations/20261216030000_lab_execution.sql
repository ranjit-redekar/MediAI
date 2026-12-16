-- Retain the existing decision rules, including doctor-only medication sign-off.
alter function private.can_decide(public.app_role,public.ai_action_kind) rename to can_decide_original;
create function private.can_decide(r public.app_role,k public.ai_action_kind) returns boolean
language sql immutable set search_path='' as $$
  select case k when 'record' then r in ('doctor','assistant-doctor')
    when 'billing' then r in ('admin','receptionist')
    else private.can_decide_original(r,k) end;
$$;
alter table public.ai_actions drop column requires_clinician;
alter table public.ai_actions add column requires_clinician boolean generated always as
  (kind in ('record','monitoring','medication')) stored;

create function private.lab_execution() returns trigger language plpgsql security definer set search_path='' as $$
declare
  p jsonb := new.payload;
  patient_name text;
  lab_key text := 'L-' || new.id;
  test private.clinical_entries;
begin
  if new.status = 'dismissed' or old.status = 'dismissed' then return new; end if;
  if new.kind = 'lab' then
    if new.status = 'pending' then
      delete from private.clinical_entries where ws=new.workspace_id and entity='labs'
        and action_id=new.id and body->>'status'='Pending';
      if not found then raise exception 'Only uncollected orders can be cancelled.'; end if;
      return new;
    end if;
    select full_name into patient_name from public.patients
      where workspace_id=new.workspace_id and id::text=new.patient_ref;
    if patient_name is distinct from new.patient_name or patient_name is null
      or nullif(p->>'testName','') is null or nullif(p->>'doctorId','') is null
      or (p->>'collectOn')::date is distinct from private.hospital_today(new.workspace_id)
      or new.detail is distinct from old.detail then
      raise exception 'Request a fresh lab draft for this patient and collection date.';
    end if;
    insert into private.clinical_entries(ws,entity,key,patient,action_id,body)
      values(new.workspace_id,'labs',lab_key,new.patient_ref::uuid,new.id,
        p || jsonb_build_object('id',lab_key,'patientId',new.patient_ref,'patientName',patient_name,
          'orderedAt',floor(extract(epoch from now())*1000),'orderedDate',p->>'collectOn','status','Pending'));
  elsif p->>'op'='release' then
    select * into test from private.clinical_entries where entity='labs' and ws=new.workspace_id
      and key=p->>'testId' and patient::text=new.patient_ref for update;
    if not found or test.body->>'status'<>'Completed' or test.body->'results' is distinct from p->'results' then
      raise exception 'The result changed. Reload the review queue.';
    end if;
    if new.status='approved' then
      if test.body->>'awaitingReview' is distinct from 'true' or new.detail is distinct from old.detail then
        raise exception 'Review the current result before releasing it.';
      end if;
      update private.clinical_entries set body=body || jsonb_build_object('awaitingReview',false,
        'reviewedBy',coalesce(nullif(new.decided_by_name,''),new.decided_by::text),'patientNote',p->>'note','releaseId',new.id)
        where ws=test.ws and entity='labs' and key=test.key;
    else
      update private.clinical_entries set body=(body - 'reviewedBy' - 'patientNote' - 'releaseId') || '{"awaitingReview":true}'::jsonb
        where ws=test.ws and entity='labs' and key=test.key and body->>'releaseId'=new.id::text;
      if not found then raise exception 'This release is no longer current.'; end if;
    end if;
  end if;
  return new;
exception when unique_violation then raise exception 'This test is already ordered for this patient and day.';
end;
$$;
create trigger lab_execution after update of status on public.ai_actions
  for each row when (new.kind in ('lab','record') and old.status <> new.status)
  execute function private.lab_execution();

create function private.review_lab() returns trigger language plpgsql set search_path='' as $$
declare
  summary text;
begin
  select string_agg(concat_ws(' ',r->>'parameter',r->>'value',r->>'unit',r->>'status'),', ')
    into summary from jsonb_array_elements(new.body->'results') r;
  if nullif(summary,'') is null or length(summary)>1800 then raise exception 'Invalid laboratory results.'; end if;
  insert into public.ai_actions(workspace_id,patient_ref,patient_name,kind,label,detail,source,rationale,payload)
    values(new.ws,new.patient::text,new.body->>'patientName','record','Release ' || (new.body->>'testName'),
      summary, 'Completed laboratory order ' || new.key,'Review every value before releasing this report to the patient.',
      jsonb_build_object('op','release','testId',new.key,'results',new.body->'results','note','Reviewed by your clinician.'));
  return new;
end;
$$;
create trigger review_lab after update of body on private.clinical_entries for each row
  when (new.entity='labs' and new.body->>'status'='Completed' and old.body->>'status'='In Progress')
  execute function private.review_lab();
