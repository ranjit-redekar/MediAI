create unique index one_pending_stock_op on public.ai_actions
  (workspace_id,(payload->>'medicineId'),(payload->>'op')) where kind='stock' and status='pending';
create function private.draft_stock(hospital uuid,item jsonb) returns void language plpgsql set search_path='' as $$
declare
  units integer := (item->>'stock')::integer;
  threshold integer := coalesce((item->>'reorderLevel')::integer,50);
  expired boolean := (item->>'expiryDate')::date<=private.hospital_today(hospital);
  amount integer;
  op text;
  cost numeric;
begin
  if units>0 and expired then op:='quarantine'; amount:=units;
  elsif units=0 or units<threshold then op:='reorder'; amount:=greatest(1,4*threshold-units);
  else return; end if;
  if op='reorder' and exists(select 1 from private.clinical_entries where ws=hospital and entity='reorders'
    and key=item->>'id') then return; end if;
  cost:=round(amount*(item->>'unitPrice')::numeric,2);
  insert into public.ai_actions(workspace_id,kind,patient_name,label,detail,source,rationale,payload)
    values(hospital,'stock','Pharmacy stock',case when op='quarantine' then 'Quarantine expired batch' else 'Create reorder request' end,
      (item->>'name') || ' · ' || amount || ' units · ' || case when op='quarantine'
        then 'expired ' || (item->>'expiryDate') else '$' || cost || ' estimated' end,
      'Inventory '||(item->>'id'),'Check the current batch and quantities before approval.',
      jsonb_build_object('medicineId',item->>'id','op',op,'amount',amount,'cost',cost,'before',item))
    on conflict do nothing;
end;
$$;
revoke all on function private.draft_stock(uuid,jsonb) from public,authenticated,anon;
create function private.inventory_changed() returns trigger language plpgsql set search_path='' as $$
begin
  -- Retire proposals tied to an obsolete balance. A delivery closes the open request.
  with retired as (
    update public.ai_actions set status='dismissed',decided_at=now(),decided_by_name='Inventory changed'
      where workspace_id=new.ws and kind='stock' and status='pending'
        and payload->>'medicineId'=new.key and payload->'before'<>new.body
      returning id,workspace_id,detail
  )
  insert into public.ai_action_log(action_id,workspace_id,status,detail,actor_name,actor_role)
    select r.id,r.workspace_id,'dismissed',r.detail,'Inventory changed',m.role from retired r
      join public.workspace_members m on m.workspace_id=r.workspace_id and m.user_id=auth.uid();
  if tg_op='UPDATE' and ((new.body->>'stock')::int>(old.body->>'stock')::int or new.body->>'expiryDate'<>old.body->>'expiryDate') then
    delete from private.clinical_entries where ws=new.ws and entity='reorders' and key=new.key;
  end if;
  perform private.draft_stock(new.ws,new.body);
  return new;
end;
$$;
create trigger inventory_changed after insert or update on private.clinical_entries for each row
  when (new.entity='medicines') execute function private.inventory_changed();

create function private.execute_stock() returns trigger language plpgsql security definer set search_path='' as $$
declare
  p jsonb:=new.payload;
  item jsonb;
  before_item jsonb:=p->'before';
begin
  if new.status='dismissed' or old.status='dismissed' then return new; end if;
  select body into item from private.clinical_entries where ws=new.workspace_id and entity='medicines'
    and key=p->>'medicineId' for update;
  if not found or new.detail is distinct from old.detail then raise exception 'Reload this inventory item.'; end if;
  if new.status='approved' then
    if item is distinct from before_item then raise exception 'Stock changed. Reload the queue.'; end if;
    if p->>'op'='quarantine' then
      update private.clinical_entries set body=body||'{"stock":0}'::jsonb,action_id=new.id
        where ws=new.workspace_id and entity='medicines' and key=p->>'medicineId';
    else
      insert into private.clinical_entries(ws,entity,key,body,action_id)
        values(new.workspace_id,'reorders',p->>'medicineId',p||jsonb_build_object('id',p->>'medicineId'),new.id);
    end if;
  elsif p->>'op'='quarantine' then
    update private.clinical_entries set body=before_item,action_id=null
      where ws=new.workspace_id and entity='medicines' and key=p->>'medicineId'
        and action_id=new.id and body=(before_item||'{"stock":0}'::jsonb);
    if not found then raise exception 'A later delivery prevents undo.'; end if;
  else
    delete from private.clinical_entries where ws=new.workspace_id and entity='reorders' and action_id=new.id;
    if not found then raise exception 'The request is already closed.'; end if;
  end if;
  return new;
end;
$$;
create trigger execute_stock after update of status on public.ai_actions for each row
  when (new.kind='stock' and new.payload is not null and old.status<>new.status)
  execute function private.execute_stock();
