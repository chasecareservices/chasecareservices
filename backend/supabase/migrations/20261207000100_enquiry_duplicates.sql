-- Stop the same person sending the same form twice (e.g. three identical job applications).
-- A repeat is refused with a friendly message while the first request is still open
-- (new, in progress or contacted). Matching is by email address or by phone number.

create or replace function public.submit_enquiry(
  enquiry_type  public.enquiry_type,
  full_name     text,
  consent_given boolean,
  email         text default null,
  phone         text default null,
  country       text default null,
  subject       text default null,
  message       text default null,
  payload       jsonb default '{}'::jsonb,
  source_page   text default null,
  website       text default null   -- honeypot: real visitors never fill this hidden field
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id     uuid;
  clean_mail text := nullif(lower(trim(email)), '');
  clean_tel  text := nullif(trim(phone), '');
  -- Last 9 digits, so 0507333239 and +233 50 733 3239 count as the same number.
  clean_digits text := case when length(regexp_replace(coalesce(phone, ''), '\D', '', 'g')) >= 9
                            then right(regexp_replace(phone, '\D', '', 'g'), 9) end;
begin
  -- Bots fill hidden fields: pretend success, store nothing.
  if nullif(trim(website), '') is not null then
    return gen_random_uuid();
  end if;

  if consent_given is not true then
    raise exception 'Consent is required' using errcode = '22023';
  end if;
  if nullif(trim(full_name), '') is null then
    raise exception 'Name is required' using errcode = '22023';
  end if;
  if clean_mail is null and clean_tel is null then
    raise exception 'An email address or phone number is required' using errcode = '22023';
  end if;
  if payload is null or jsonb_typeof(payload) <> 'object' or pg_column_size(payload) > 20000 then
    raise exception 'Invalid form data' using errcode = '22023';
  end if;

  -- At most 5 submissions per email address per hour.
  if clean_mail is not null and (
    select count(*) from public.enquiries e
    where lower(e.email) = clean_mail and e.created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'Too many submissions. Please try again later.' using errcode = '54000';
  end if;

  -- One open request per person: the same form (and the same job, course or item) from the same
  -- email address or phone number is not stored twice while the first is still being handled.
  -- General contact messages only count as repeats when the message itself is the same.
  if exists (
    select 1 from public.enquiries e
    where e.enquiry_type = submit_enquiry.enquiry_type
      and e.status in ('new', 'in_progress', 'contacted')
      and e.subject is not distinct from nullif(trim(submit_enquiry.subject), '')
      and (submit_enquiry.enquiry_type <> 'contact'
           or (nullif(trim(submit_enquiry.message), '') is not null
               and e.message = nullif(trim(submit_enquiry.message), '')))
      and (
        (clean_mail is not null and lower(e.email) = clean_mail)
        or (clean_digits is not null and right(regexp_replace(coalesce(e.phone, ''), '\D', '', 'g'), 9) = clean_digits)
      )
  ) then
    raise exception 'We already have this request from you, and our team will be in touch soon. There is no need to send it again. If something has changed, please call or WhatsApp us.'
      using errcode = '22023';
  end if;

  insert into public.enquiries (
    enquiry_type, full_name, email, phone, country, subject, message,
    payload, consent_given, source_page
  ) values (
    submit_enquiry.enquiry_type, trim(full_name), clean_mail, clean_tel, nullif(trim(country), ''),
    nullif(trim(subject), ''), nullif(trim(message), ''),
    submit_enquiry.payload, true, nullif(trim(source_page), '')
  )
  returning id into new_id;

  return new_id;
end;
$$;
