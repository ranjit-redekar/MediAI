-- Existing hospitals continue to use the built-in record book.
create table private.ehr_connections (
 ws uuid primary key references public.workspaces on delete cascade,
 builtin boolean not null, linked boolean not null, address text not null,
 version integer not null check(version>0),
 check (not linked or address<>''),
 check (address='' or (length(address)<=500 and address ~* '^https://[a-z0-9.-]+(:[0-9]+)?(/[a-z0-9._~/-]*)?$'))
);
revoke all on private.ehr_connections from public, anon, authenticated;
create trigger notify_connections after insert or update on private.ehr_connections
 for each row execute function private.signal_change('ws');

create function public.ehr_settings(hospital uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare config private.ehr_connections;
begin
 if not private.is_staff(hospital) then raise exception 'Staff only' using errcode='42501'; end if;
 select * into config from private.ehr_connections where ws=hospital;
 return jsonb_build_object('internal',coalesce(config.builtin,true),'external',coalesce(config.linked,false),
 'url',case when config.linked or private.is_admin(hospital) then coalesce(config.address,'') else '' end,
 'version',coalesce(config.version,0));
end $$;

create function public.configure_ehr(hospital uuid,builtin boolean,linked boolean,address text,expected integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.is_admin(hospital) then raise exception 'Administrator required' using errcode='42501'; end if;
 perform 1 from public.workspaces where id=hospital for update;
 if expected is distinct from coalesce((select version from private.ehr_connections where ws=hospital),0)
  then raise exception 'Connections changed. Review the current settings.'; end if;
 insert into private.ehr_connections as c values(hospital,builtin,linked,btrim(address),expected+1)
 on conflict(ws) do update set builtin=excluded.builtin,linked=excluded.linked,address=excluded.address,version=excluded.version;
 insert into private.clinical_audit(ws,entity,key,actor,operation)
 values(hospital,'connections','EHR',auth.uid(),format('Built-in %s · External %s',builtin,linked));
 return public.ehr_settings(hospital);
end $$;
revoke all on function public.ehr_settings(uuid),public.configure_ehr(uuid,boolean,boolean,text,integer) from public,anon;
grant execute on function public.ehr_settings(uuid),public.configure_ehr(uuid,boolean,boolean,text,integer) to authenticated;

-- Preserve historical charts for review. Prevent both direct and approved filing.
create function private.guard_chart() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from private.ehr_connections where ws=new.ws and not builtin)
 then raise exception 'Built-in EHR filing is disabled for this hospital.'; end if;
 return new;
end $$;
create trigger check_ehr before insert or update on private.clinical_entries for each row
 when (new.entity='records') execute function private.guard_chart();

-- Lab review uses the same action kind, but a different operation.
create function private.skip_chart_draft() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from private.ehr_connections where ws=new.workspace_id and not builtin) then return null;end if;
 return new;
end $$;
create trigger check_chart_draft before insert on public.ai_actions for each row
 when (new.kind='record' and new.payload->>'op'='file') execute function private.skip_chart_draft();
revoke all on function private.guard_chart(),private.skip_chart_draft() from public,anon,authenticated;
