-- Run on a disposable migrated database with psql as postgres.
begin;
do $$
declare
  ws uuid := gen_random_uuid();
  account uuid := gen_random_uuid();
  staff uuid := gen_random_uuid();
  patient uuid := gen_random_uuid();
  slot jsonb;
  draft uuid;
begin
  insert into auth.users(id) values (account),(staff);
  insert into public.workspaces(id,name,slug) values(ws,'Test clinic',ws::text);
  insert into public.workspace_members(workspace_id,user_id,role)
    values(ws,account,'patient'),(ws,staff,'receptionist');
  insert into public.patients(workspace_id,id,full_name) values(ws,patient,'Demo Patient');
  insert into public.appointment_slots(workspace_id,doctor_id,doctor_name,specialty,starts_at)
    values(ws,'D1','Dr Test','Cardiology',date_trunc('hour',now())+interval '2 days');
  perform set_config('request.jwt.claim.sub',account::text,true);
  begin
    perform public.portal_booking(ws);
    raise exception 'Unlinked patient allowed';
  exception when insufficient_privilege then null; end;
  insert into public.patient_accounts values(ws,account,patient);
  slot := public.portal_booking(ws)->'options'->0;
  assert slot->>'doctorId'='D1';
  begin
    perform public.portal_booking(ws,slot||'{"doctorName":"Changed"}'::jsonb);
    raise exception 'Modified slot allowed';
  exception when sqlstate 'PT409' then null; end;
  update public.appointment_slots set available=false where workspace_id=ws;
  begin
    perform public.portal_booking(ws,slot);
    raise exception 'Stale slot allowed';
  exception when sqlstate 'PT409' then null; end;
  update public.appointment_slots set available=true where workspace_id=ws;
  perform public.portal_booking(ws,slot);
  assert jsonb_array_length(public.portal_booking(ws,slot)->'pending')=1;
  select id into strict draft from public.ai_actions where workspace_id=ws and patient_ref=patient::text;
  assert not exists(select from public.appointments where workspace_id=ws);
  begin
    perform public.decide_action(draft,'approved');
    raise exception 'Patient self approval allowed';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',staff::text,true);
  perform public.decide_action(draft,'approved');
  perform set_config('request.jwt.claim.sub',account::text,true);
  assert public.portal_booking(ws)->'options'='[]'::jsonb;
  assert public.portal_booking(ws)->'pending'='[]'::jsonb;
  assert exists(select from public.appointments where workspace_id=ws and patient_id=patient);
end;
$$;
rollback;
