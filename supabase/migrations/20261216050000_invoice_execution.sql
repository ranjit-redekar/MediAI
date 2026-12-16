create function private.draft_invoice() returns trigger language plpgsql set search_path='' as $$
declare
  lines jsonb;
  subtotal numeric;
  tax numeric;
begin
  with charges as (
    select 'Consultation — ' || (d.body->>'name') description, (d.body->>'consultationFee')::numeric price
      from jsonb_array_elements(new.body->'consultations') c join private.clinical_entries d
        on d.ws=new.ws and d.entity='doctors' and d.key=c->>'doctorId'
    union all
    select 'Prescription — ' || (m.body->>'name'),(m.body->>'unitPrice')::numeric
      from jsonb_array_elements(new.body->'prescription') r join private.clinical_entries m
        on m.ws=new.ws and m.entity='medicines' and m.key=r->>'medicineId'
      where r->>'dispensed'='true'
  )
  select jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'description',description,
    'quantity',1,'unitPrice',round(price,2),'total',round(price,2))),sum(round(price,2))
    into lines,subtotal from charges where price>0;
  if subtotal is null then return new; end if;
  tax := round(subtotal * 0.08,2);
  insert into public.ai_actions(workspace_id,patient_ref,patient_name,kind,label,detail,source,rationale,payload)
    values(new.ws,new.patient::text,new.body->>'patientName','billing','Issue invoice',
      'Total $'||(subtotal+tax)||' including $'||tax||' tax','Visit '||new.key,
      (select string_agg((item->>'description')||' $'||(item->>'total'),', ') from jsonb_array_elements(lines) item),
      jsonb_build_object('op','invoice','invoice',jsonb_build_object('id','B-'||new.key,'visitId',new.key,
        'patientId',new.patient,'patientName',new.body->>'patientName','date',private.hospital_today(new.ws),
        'items',lines,'subtotal',subtotal,'discount',0,'tax',tax,'total',subtotal+tax,'status','Pending')));
  return new;
end;
$$;
create trigger draft_invoice after update of body on private.clinical_entries for each row
  when (new.entity='visits' and new.body->>'stage'='Completed' and old.body->>'stage'<>'Completed')
  execute function private.draft_invoice();

create function private.issue_invoice() returns trigger language plpgsql security definer set search_path='' as $$
declare
  invoice jsonb := new.payload->'invoice';
begin
  if new.status='approved' then
    if invoice is null or new.detail is distinct from old.detail then raise exception 'Review the original invoice.'; end if;
    insert into private.clinical_entries(ws,entity,key,patient,body,action_id)
      values(new.workspace_id,'bills',invoice->>'id',new.patient_ref::uuid,invoice,new.id);
  elsif old.status='approved' then
    delete from private.clinical_entries where entity='bills' and ws=new.workspace_id
      and action_id=new.id and body->>'status'='Pending';
    if not found then raise exception 'A settled invoice cannot be withdrawn.'; end if;
  end if;
  return new;
end;
$$;
create trigger issue_invoice after update of status on public.ai_actions for each row
  when (new.kind='billing' and old.status<>new.status) execute function private.issue_invoice();
