-- External mode may use CareConnect profiles without a separate staff sign-in link.
-- Preserve the independent HTTPS address constraint and existing addresses.
alter table private.ehr_connections drop constraint ehr_connections_check;
