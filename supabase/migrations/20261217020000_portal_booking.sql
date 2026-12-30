-- Only accept an exact, current slot. Never take patient identity, free text,
-- action kind or approval status from the browser.
create function public.portal_booking(hospital uuid, selection jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  person public.patients;
  options jsonb;
  pending jsonb;
  slot jsonb;
begin
  select p.* into person from public.patient_accounts a
    join public.workspace_members m using (workspace_id,user_id)
    join public.patients p on p.workspace_id=a.workspace_id and p.id=a.patient_id
    where a.workspace_id=hospital and a.user_id=auth.uid() and m.role='patient'
    for update of a;
  if not found then raise exception 'Linked patient required.' using errcode='42501'; end if;

  select coalesce(jsonb_agg(b),'[]') into options from public.booking_options(hospital,person.id) b;
  select coalesce(jsonb_agg(booking order by created_at),'[]') into pending
    from public.ai_actions where workspace_id=hospital and patient_ref=person.id::text
      and kind='appointment' and status='pending' and source='Patient portal'
      and booking->>'date' >= private.hospital_today(hospital)::text;

  if selection is not null and not exists (
    select from jsonb_array_elements(pending) item where item=selection
  ) then
    select item into slot from jsonb_array_elements(options) item where item=selection;
    if slot is null or exists (
      select from jsonb_array_elements(pending) item
      where item->>'date'=slot->>'date' and item->>'time'=slot->>'time'
    ) then raise exception 'Time unavailable.' using errcode='PT409'; end if;

    insert into public.ai_actions(workspace_id,patient_ref,patient_name,kind,label,detail,source,booking)
      values(hospital,person.id::text,person.full_name,'appointment','In-person visit requested',
        format('%s · %s · %s %s (%s)',slot->>'doctorName',slot->>'specialty',slot->>'date',
          slot->>'time',slot->>'timeZone'),'Patient portal',slot);
    pending := pending || jsonb_build_array(slot);
  end if;
  return jsonb_build_object('options',options,'pending',pending,'today',private.hospital_today(hospital));
end;
$$;
revoke all on function public.portal_booking(uuid,jsonb) from public,anon;
grant execute on function public.portal_booking(uuid,jsonb) to authenticated;
