alter type public.ai_action_kind add value if not exists 'record';
alter type public.ai_action_kind add value if not exists 'billing';
alter table public.ai_actions add column payload jsonb;
-- The API never exposes the underlying documents. Each RPC checks the caller
-- and workspace, and the patient FK prevents cross-hospital associations.
create table private.clinical_entries (
  ws uuid not null references public.workspaces on delete cascade,
  entity text not null check (entity in ('patients','doctors','visits','labs','medicines','bills','records','prescriptions','reorders','appointments')),
  key text not null check (length(key) between 1 and 150),
  patient uuid,
  body jsonb not null check (jsonb_typeof(body) = 'object' and body ? 'id' and body->>'id' = key),
  action_id uuid references public.ai_actions on delete set null,
  changed_at timestamptz not null default clock_timestamp(),
  primary key (ws, entity, key),
  foreign key (ws, patient) references public.patients on delete cascade
);
create index clinical_by_patient on private.clinical_entries(ws, patient, entity);
create unique index one_lab_collection on private.clinical_entries(ws,patient,(body->>'testName'),(body->>'collectOn')) where entity='labs';
create unique index one_invoice_per_visit on private.clinical_entries(ws,(body->>'visitId')) where entity='bills';
create unique index one_execution on private.clinical_entries(action_id, entity) where action_id is not null;
create table private.clinical_audit (
  id bigint generated always as identity primary key,
  ws uuid not null, entity text not null, key text not null, actor uuid,
  action_id uuid, operation text not null, occurred_at timestamptz default clock_timestamp()
);
revoke all on private.clinical_entries, private.clinical_audit from public, authenticated, anon;
create function private.audit_clinical() returns trigger language plpgsql set search_path='' as $$
begin
  insert into private.clinical_audit(ws,entity,key,actor,action_id,operation)
    values(coalesce(new.ws,old.ws),coalesce(new.entity,old.entity),coalesce(new.key,old.key),
      auth.uid(),coalesce(new.action_id,old.action_id),tg_op);
  if tg_op = 'UPDATE' then new.changed_at := clock_timestamp(); end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger clinical_changes before insert or update or delete on private.clinical_entries
for each row execute function private.audit_clinical();

create function private.hospital_today(hospital uuid) returns date language sql stable set search_path='' as $$
  select (now() at time zone time_zone)::date from public.workspaces where id=hospital;
$$;
