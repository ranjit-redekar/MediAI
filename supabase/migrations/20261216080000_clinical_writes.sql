-- Compare each edited row with what the user actually opened. A stale write
-- fails the whole batch instead of replacing a colleague's newer changes.
create function private.write_entry(hospital uuid, actor public.app_role, kind text, prior jsonb, item jsonb)
returns void language plpgsql set search_path='' as $$
declare
  k text:=coalesce(item->>'id',prior->>'id');
  existing private.clinical_entries;
  person uuid;
  old_stage text;
  stage text:=item->>'stage';
  rx jsonb;
  last_rx jsonb;
  rec jsonb;
  today date:=private.hospital_today(hospital);
  clinical boolean:=actor in ('doctor','assistant-doctor');
  desk boolean:=actor in ('admin','receptionist','doctor','assistant-doctor','nurse');
begin
  select * into existing from private.clinical_entries where ws=hospital and entity=kind and key=k for update;
  if kind='patients' then
    if item is null or not desk then raise exception 'Patient registration permission required.'; end if;
    person:=k::uuid;
    if nullif(btrim(item->>'name'),'') is null then raise exception 'Patient name required.'; end if;
    if prior is null then
      insert into public.patients(workspace_id,id,full_name) values(hospital,person,item->>'name');
    else
      update public.patients set full_name=item->>'name' where workspace_id=hospital and id=person and full_name=prior->>'name';
      if not found then raise exception 'Patient changed. Refresh before saving.'; end if;
    end if;
    if existing.key is not null and not (prior - 'medicalHistory' @> existing.body) then
      raise exception 'Patient changed. Refresh before saving.';
    end if;
    if coalesce(item->'medicalHistory','[]')<>coalesce(prior->'medicalHistory','[]') then
      rec:=item->'medicalHistory'->0;
      if not clinical or (item->'medicalHistory')-0<>coalesce(prior->'medicalHistory','[]')
        or nullif(btrim(rec->>'diagnosis'),'') is null
        or (actor<>'doctor' and jsonb_array_length(coalesce(rec->'medications','[]'))>0) then
        raise exception 'Clinician signature required. Only a doctor may sign medication.';
      end if;
      insert into private.clinical_entries(ws,entity,key,patient,body)
        values(hospital,'records',rec->>'id',person,rec||jsonb_build_object('signedBy',auth.uid(),'signedAt',now()));
    end if;
    item:=item-'medicalHistory';
  else
    -- The server adds visitDate before a second edit in the same batch can see it.
    if (case when kind='visits' and not (prior ? 'visitDate') then existing.body-'visitDate'
             else existing.body end) is distinct from prior then
      raise exception 'Record changed. Refresh before saving.';
    end if;
    if kind in ('visits','appointments','labs','bills') then
      person:=coalesce(item,prior)->>'patientId';
      if person is null or (prior is not null and person is distinct from existing.patient) then
        raise exception 'The patient cannot be changed.';
      end if;
    end if;
    case kind
      when 'doctors' then
        if actor<>'admin' then raise exception 'Administrator required.'; end if;
      when 'appointments' then
        if not desk or existing.action_id is not null or exists(
          select 1 from private.clinical_entries where ws=hospital and entity='visits' and key='V-'||k
        ) then raise exception 'This appointment cannot be edited here.'; end if;
        if item is not null and (item->>'time' !~ '^([01][0-9]|2[0-3]):(00|30)$'
          or (item->>'date')::date<today or not exists(select 1 from private.clinical_entries d
            where d.ws=hospital and d.entity='doctors' and d.key=item->>'doctorId')) then
          raise exception 'Check appointment date, time and doctor.';
        end if;
      when 'labs' then
        if actor not in ('admin','lab-technician','nurse') or prior is null or item is null then
          raise exception 'This order must originate from an approved draft.';
        end if;
        if prior->>'status'='Pending' and item=prior||'{"status":"In Progress"}'::jsonb then null;
        elsif actor='lab-technician' and prior->>'status'='In Progress' and item->>'status'='Completed' and item->>'awaitingReview'='true'
          and item-array['status','completedDate','results','awaitingReview']=prior-'status'
          and jsonb_array_length(item->'results')>0 then null;
        elsif actor in ('admin','lab-technician') and prior->>'status'='Completed' and item-array['criticalCalledAt','criticalCalledBy']=prior-array['criticalCalledAt','criticalCalledBy']
          and item ? 'criticalCalledAt' then null;
        else raise exception 'Invalid lab transition.'; end if;
      when 'bills' then
        if actor not in ('admin','receptionist') or item is null or prior is null
          or item-array['status','paymentMethod']<>prior-array['status','paymentMethod']
          or not ((prior->>'status' in ('Pending','Overdue') and item->>'status'='Paid')
            or (prior->>'status'='Paid' and item->>'status' in ('Pending','Overdue'))) then
          raise exception 'Invalid payment change.';
        end if;
      when 'medicines' then
        if actor not in ('admin','pharmacist') or item is null or (item->>'stock')::int<0 or (item->>'unitPrice')::numeric<0
          or nullif(item->>'expiryDate','') is null then raise exception 'Invalid inventory change.'; end if;
      when 'visits' then
        old_stage:=prior->>'stage';
        if item is null then
          if not desk or old_stage is distinct from 'Reception' then raise exception 'Cannot withdraw this visit.'; end if;
        elsif prior is null then
          if not desk or stage is distinct from 'Reception' or item->'prescription' is distinct from '[]'::jsonb
            or item->'consultations' is distinct from '[]'::jsonb then raise exception 'Start with check-in.'; end if;
          if k like 'V-A%' then
            perform 1 from private.clinical_entries where ws=hospital and entity='appointments' and key=substr(k,3)
              and patient=person and body->>'status'='Scheduled' and body->>'date'=today::text for update;
            if not found then raise exception 'Booking no longer available.'; end if;
          end if;
        elsif old_stage='Reception' then
          if not desk or stage not in ('Reception','Consultation') or item->'prescription' is distinct from '[]'::jsonb
            then raise exception 'Invalid reception transition.'; end if;
        elsif old_stage='Consultation' and actor='nurse' then
          if item-'vitals'<>prior-'vitals' then raise exception 'Only vitals can be updated here.'; end if;
        elsif old_stage='Consultation' then
          if not clinical or stage not in ('Consultation','Pharmacy','Completed')
            or (stage='Completed' and jsonb_array_length(item->'prescription')>0) then
            raise exception 'A clinician must complete the consultation and sign prescriptions.';
          end if;
        elsif old_stage='Pharmacy' then
          if actor<>'pharmacist' or stage not in ('Consultation','Pharmacy','Completed')
            or (stage='Consultation' and item->'prescription' is distinct from prior->'prescription')
            or item->'consultations' is distinct from (case when stage='Consultation'
              then jsonb_set(prior->'consultations','{-1,completed}','false') else prior->'consultations' end)
            or jsonb_array_length(item->'prescription')<>jsonb_array_length(prior->'prescription')
            or item-array['stage','prescription','consultations']<>prior-array['stage','prescription','consultations'] then
            raise exception 'Invalid pharmacy transition.';
          end if;
          for rx,last_rx in select n.value,o.value from jsonb_array_elements(item->'prescription') with ordinality n
            join jsonb_array_elements(prior->'prescription') with ordinality o using (ordinality) loop
            if rx-'dispensed'<>last_rx-'dispensed' or (last_rx->>'dispensed'='true' and rx<>last_rx)
              or (stage='Completed' and rx->>'dispensed' is distinct from 'true') then raise exception 'Signed prescription changed.'; end if;
            if rx->>'dispensed'='true' and last_rx->>'dispensed'='false' then
              update private.clinical_entries set body=jsonb_set(body,'{stock}',to_jsonb((body->>'stock')::integer-1))
                where ws=hospital and entity='medicines' and key=rx->>'medicineId'
                  and (body->>'stock')::integer>0 and (body->>'expiryDate')::date>today;
              if not found then raise exception 'Stock unavailable for dispensing.'; end if;
            end if;
          end loop;
        else raise exception 'Visit already closed.'; end if;
        if item is not null then
          if stage is null or jsonb_typeof(item->'prescription') is distinct from 'array'
            or jsonb_typeof(item->'consultations') is distinct from 'array' then raise exception 'Invalid visit.'; end if;
          item:=item||jsonb_build_object('visitDate',coalesce(existing.body->>'visitDate',today::text));
          if stage in ('Pharmacy','Completed') and k like 'V-A%' then
            update private.clinical_entries set body=body||'{"status":"Completed"}'::jsonb
              where ws=hospital and entity='appointments' and key=substr(k,3);
          end if;
        end if;
      else raise exception 'Unsupported clinical change.';
    end case;
  end if;
  if item is null then
    delete from private.clinical_entries where ws=hospital and entity=kind and key=k;
  elsif existing.key is null then
    insert into private.clinical_entries(ws,entity,key,patient,body) values(hospital,kind,k,person,item);
  else
    update private.clinical_entries set body=item where ws=hospital and entity=kind and key=k;
  end if;
end;
$$;
revoke all on function private.write_entry(uuid,public.app_role,text,jsonb,jsonb) from public,anon,authenticated;

create function public.save_clinical(hospital uuid, changes jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  actor public.app_role;
  change jsonb;
begin
  select role into actor from public.workspace_members where workspace_id=hospital and user_id=auth.uid() for share;
  if not found or actor='patient' then raise exception 'Staff membership required.' using errcode='42501'; end if;
  for change in select value from jsonb_array_elements(changes) loop
    perform private.write_entry(hospital,actor,change->>'entity',change->'prior',change->'item');
  end loop;
end;
$$;
revoke all on function public.save_clinical(uuid,jsonb) from public,anon;
grant execute on function public.save_clinical(uuid,jsonb) to authenticated;
