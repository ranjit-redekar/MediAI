-- Run against a migrated, isolated test database. All fixture writes roll back.
begin;
do $$
declare
 a uuid:=gen_random_uuid(); pt uuid:=gen_random_uuid(); other_user uuid:=gen_random_uuid();
 w uuid:=gen_random_uuid(); other_ws uuid:=gen_random_uuid(); person uuid:=gen_random_uuid(); dependent uuid:=gen_random_uuid();
 snapshot jsonb;
begin
 insert into auth.users(id,email,raw_user_meta_data) values(a,a||'@example.test','{}'),(pt,pt||'@example.test','{}'),(other_user,other_user||'@example.test','{}');
 insert into public.workspaces(id,name,slug) values(w,'One',w::text),(other_ws,'Two',other_ws::text);
 insert into public.workspace_members(workspace_id,user_id,role) values(w,a,'admin'),(w,pt,'patient'),(other_ws,other_user,'admin');
 insert into public.patients(workspace_id,id,full_name) values(w,person,'Test'),(w,dependent,'Family');
 insert into public.patient_accounts values(w,pt,person);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert public.ehr_settings(w)='{"internal":true,"external":false,"url":"","version":0}'::jsonb;
 snapshot:=public.configure_ehr(w,true,true,'https://records.example.org/sign-in',0);
 assert snapshot->>'external'='true' and snapshot->>'internal'='true';
 begin
  perform public.configure_ehr(w,false,false,'',0);
  raise exception 'Stale EHR configuration accepted';
 exception when raise_exception then if sqlerrm not like 'Connections changed%' then raise; end if; end;
 begin
  perform public.configure_ehr(w,true,true,'http://records.example.org',1);
  raise exception 'Insecure URL accepted';
 exception when check_violation then null; end;
 insert into private.clinical_entries(ws,entity,key,patient,body) values(w,'records','existing',person,'{"id":"existing"}');
 snapshot:=public.configure_ehr(w,false,true,'',1);
 assert snapshot->>'url'='';
 assert snapshot->>'external'='true' and snapshot->>'internal'='false';
 assert exists(select from private.clinical_entries where ws=w and entity='records' and key='existing');
 begin
  insert into private.clinical_entries(ws,entity,key,patient,body) values(w,'records','blocked',person,'{"id":"blocked"}');
  raise exception 'Disabled chart accepted write';
 exception when raise_exception then if sqlerrm not like 'Built-in EHR%' then raise; end if; end;
 insert into public.ai_actions(workspace_id,kind,label,detail,payload) values(w,'record','Sign visit','Test','{"op":"file"}');
 assert not found;
 insert into public.ai_actions(workspace_id,kind,label,detail,payload) values(w,'record','Review lab','Test','{"op":"release"}');
 assert found;
 snapshot:=public.configure_ehr(w,false,false,'',2);
 assert snapshot->>'external'='false' and snapshot->>'internal'='false';
 snapshot:=public.configure_ehr(w,true,false,'',3);
 insert into private.clinical_entries(ws,entity,key,patient,body) values(w,'records','restored',person,'{"id":"restored"}');
 begin
  perform public.configure_ehr(other_ws,true,true,'https://example.org',0);
  raise exception 'Cross-hospital change allowed';
 exception when insufficient_privilege then null; end;
 perform public.change_bed(w,'North / 1',0,'Available',null);
 perform public.change_bed(w,'North / 2',0,'Available',null);
 perform public.change_bed(w,'North / 1',1,'Occupied',person);
 begin
  perform public.change_bed(w,'North / 2',1,'Occupied',person);
  raise exception 'Duplicate assignment';
 exception when unique_violation then null; end;
 begin
  perform public.change_bed(w,'North / 1',1,'Cleaning',null);
  raise exception 'Stale assignment accepted';
 exception when raise_exception then if sqlerrm not like 'Bed changed%' then raise; end if; end;
 assert public.operations(w)->'beds'->0->>'status'='Occupied';
 assert public.reserve_report(w);
 assert not public.reserve_report(other_ws);
 assert (select revision from public.workspace_updates where workspace_id=w)>=3;
 begin
  perform public.operations(other_ws);
  raise exception 'Cross-workspace read';
 exception when no_data_found then null; end;
 insert into private.clinical_entries(ws,entity,key,patient,body) values
 (w,'appointments','A1',person,jsonb_build_object('id','A1','status','Scheduled','date',private.hospital_today(w),'time','09:00','doctorId','1')),
 (w,'appointments','A2',dependent,jsonb_build_object('id','A2','status','Scheduled','date',private.hospital_today(w),'time','10:00','doctorId','2','notes','private'));
 perform set_config('request.jwt.claim.sub',pt::text,true);
 begin
  perform public.configure_ehr(w,false,false,'',4);
  raise exception 'Patient changed EHR settings';
 exception when insufficient_privilege then null; end;
 begin
  perform public.ehr_settings(w);
  raise exception 'Patient read EHR settings';
 exception when insufficient_privilege then null; end;
 assert not public.reserve_report(w);
 assert not (public.operations(w) ? 'audit');
 assert not (public.operations(w) ? 'beds');
 begin
  perform public.change_bed(w,'North / 1',2,'Cleaning',null);
  raise exception 'Patient edited beds';
 exception when raise_exception then if sqlerrm not like 'Bed permission%' then raise; end if; end;
 perform public.visit_request(w,'A1','Cancel');
 assert public.operations(w)->'requests'->0->>'booking'='A1';
 assert public.operations(w)->'family'='null'::jsonb;
 insert into public.family_access values(w,pt,dependent,now()+interval '1 day');
 snapshot:=public.operations(w);
 assert snapshot->'family'->0->'appointments'->0->>'time'='10:00';
 assert snapshot::text not like '%private%';
 begin
  perform public.visit_request(w,'A2','Cancel');
  raise exception 'Dependent write allowed';
 exception when raise_exception then if sqlerrm not like 'Booking unavailable%' then raise; end if; end;
 update public.family_access set expires_at=now() where workspace_id=w;
 assert public.operations(w)->'family'='null'::jsonb;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.visit_request(w,'A1','Reviewed');
 assert jsonb_array_length(public.operations(w)->'audit')>=7;
end $$;
rollback;
