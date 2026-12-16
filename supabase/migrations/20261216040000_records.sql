-- Staff draft from persisted history. No email, phone, address or avatar is needed.
create function public.draft_patient(hospital uuid, person uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('ref',p.id,'name',p.full_name,'today',private.hospital_today(hospital),
    'age',e.body->'age','gender',e.body->'gender','allergies',e.body->'allergies',
    'status',e.body->'status','riskScore',e.body->'aiRiskScore',
    'history',coalesce((select jsonb_agg(r.body order by r.changed_at desc) from
      (select body,changed_at from private.clinical_entries where ws=hospital and patient=person
        and entity='records' order by changed_at desc limit 5) r),'[]'::jsonb))
  from public.patients p left join private.clinical_entries e
    on e.ws=p.workspace_id and e.entity='patients' and e.key=p.id::text
  where p.workspace_id=hospital and p.id=person and exists
    (select 1 from public.workspace_members where workspace_id=hospital and user_id=auth.uid()
      and role in ('admin','doctor','assistant-doctor'));
$$;
revoke all on function public.draft_patient(uuid,uuid) from public,anon;
grant execute on function public.draft_patient(uuid,uuid) to authenticated;

create function private.visit_record() returns trigger language plpgsql set search_path='' as $$
declare
  v jsonb := new.body;
  diagnosis text;
  notes text;
  meds jsonb;
  doc text;
  record_body jsonb;
begin
  select string_agg(c->>'diagnosis','; ' order by i),string_agg(nullif(c->>'notes',''),E'\n' order by i),
    (array_agg(c->>'doctorId' order by i desc))[1] into diagnosis,notes,doc
    from jsonb_array_elements(v->'consultations') with ordinality as t(c,i)
    where btrim(c->>'diagnosis')<>'';
  if diagnosis is null then raise exception 'Enter a diagnosis before finishing a visit.'; end if;
  select coalesce(jsonb_agg((r->>'name') || ' — ' || (r->>'dosage')),'[]'::jsonb)
    into meds from jsonb_array_elements(v->'prescription') r;
  record_body := jsonb_strip_nulls(jsonb_build_object('id','MR-'||new.key,'date',private.hospital_today(new.ws),
    'diagnosis',diagnosis,'notes',coalesce(notes,v->>'reason',''),'symptoms',v->'symptoms',
    'medications',meds,'doctorId',doc,'vitals',v->'vitals'));
  insert into public.ai_actions(workspace_id,patient_ref,patient_name,kind,label,detail,source,rationale,payload)
    values(new.ws,new.patient::text,v->>'patientName','record','Sign visit record',
      diagnosis || ' · ' || coalesce(notes,'') || ' · ' || meds::text,
      'Visit '||new.key,'Review the completed consultation before filing it.',
      jsonb_build_object('op','file','record',record_body,'visitId',new.key));
  return new;
end;
$$;
create trigger visit_record after update of body on private.clinical_entries for each row
  when (new.entity='visits' and new.body->>'stage'='Completed' and old.body->>'stage'<>'Completed')
  execute function private.visit_record();

create function private.file_record() returns trigger language plpgsql security definer set search_path='' as $$
declare
  r jsonb := new.payload->'record';
begin
  if new.status='approved' then
    if r is null or new.detail is distinct from old.detail then raise exception 'Review the original record.'; end if;
    insert into private.clinical_entries(ws,entity,key,patient,body,action_id)
      values(new.workspace_id,'records',r->>'id',new.patient_ref::uuid,
        r||jsonb_build_object('signedBy',new.decided_by,'signedAt',now()),new.id);
  elsif old.status='approved' then
    delete from private.clinical_entries where entity='records' and ws=new.workspace_id and action_id=new.id;
    if not found then raise exception 'Record is no longer available for undo.'; end if;
  end if;
  return new;
end;
$$;
create trigger file_record after update of status on public.ai_actions for each row
  when (new.kind='record' and new.payload->>'op'='file' and old.status<>new.status)
  execute function private.file_record();

-- Sending a prescription to the store is an explicit doctor signature.
-- A free-text model recommendation never becomes a prescription.
create function private.sign_prescription() returns trigger language plpgsql set search_path='' as $$
declare
  item jsonb;
begin
  if new.body->>'stage'='Pharmacy' and old.body->>'stage'='Consultation' then
    if not exists(select 1 from public.workspace_members where workspace_id=new.ws and user_id=auth.uid() and role='doctor')
      or jsonb_array_length(new.body->'prescription')=0 then raise exception 'Doctor signature required.'; end if;
    for item in select value from jsonb_array_elements(new.body->'prescription') loop
      if nullif(btrim(item->>'dosage'),'') is null or item->>'dispensed' is distinct from 'false'
        or not exists(select 1 from private.clinical_entries m where m.ws=new.ws and m.entity='medicines'
          and m.key=item->>'medicineId' and m.body->>'name'=item->>'name') then
        raise exception 'Check medicine and dosage before signing.';
      end if;
    end loop;
    insert into private.clinical_entries(ws,entity,key,patient,body)
      values(new.ws,'prescriptions',new.key,new.patient,jsonb_build_object('id',new.key,'signedBy',auth.uid(),
        'signedAt',now(),'items',new.body->'prescription'));
  elsif old.body->>'stage'='Pharmacy' and new.body->>'stage'='Consultation' then
    if exists(select 1 from jsonb_array_elements(old.body->'prescription') r where r->>'dispensed'='true')
      then raise exception 'A dispensed prescription cannot be withdrawn.'; end if;
    delete from private.clinical_entries where ws=new.ws and entity='prescriptions' and key=new.key;
  end if;
  return new;
end;
$$;
create trigger sign_prescription after update of body on private.clinical_entries for each row
  when (new.entity='visits' and new.body->>'stage'<>old.body->>'stage')
  execute function private.sign_prescription();
