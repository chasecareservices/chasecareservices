-- submit_enquiry(): the same request from the same person is not stored twice while it is open.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

set local role anon;

select isnt(
  public.submit_enquiry(enquiry_type => 'worker_application', full_name => 'Asare Hannah', consent_given => true,
                        email => 'hannah@example.com', phone => '0507333239', subject => 'Job application: Caregiver'),
  null, 'a first job application is accepted');

select throws_ok(
  $$ select public.submit_enquiry(enquiry_type => 'worker_application', full_name => 'Asare Hannah', consent_given => true,
                                  email => 'HANNAH@example.com', phone => '0507333239', subject => 'Job application: Caregiver') $$,
  '22023', null, 'the same application from the same email is refused');

select throws_ok(
  $$ select public.submit_enquiry(enquiry_type => 'worker_application', full_name => 'Asare Hannah', consent_given => true,
                                  email => 'hannah@typo.com', phone => '+233 50 733 3239', subject => 'Job application: Caregiver') $$,
  '22023', null, 'the same application from the same phone number (any format) is refused');

select isnt(
  public.submit_enquiry(enquiry_type => 'worker_application', full_name => 'Asare Hannah', consent_given => true,
                        email => 'hannah@example.com', phone => '0507333239', subject => 'Job application: Nurse'),
  null, 'an application for a different job is accepted');

select isnt(
  public.submit_enquiry(enquiry_type => 'worker_application', full_name => 'Ama', consent_given => true,
                        email => 'ama@example.com', subject => 'Job application: Caregiver'),
  null, 'another person can apply for the same job');

-- Once the office has finished with the first request, the person may apply again.
reset role;
update public.enquiries set status = 'closed'
 where email = 'hannah@example.com' and subject = 'Job application: Caregiver';
set local role anon;
select isnt(
  public.submit_enquiry(enquiry_type => 'worker_application', full_name => 'Asare Hannah', consent_given => true,
                        email => 'hannah@example.com', subject => 'Job application: Caregiver'),
  null, 'a new application is accepted after the earlier one was closed');

-- General contact messages: only an identical message counts as a repeat.
select public.submit_enquiry(enquiry_type => 'contact', full_name => 'Kojo', consent_given => true,
                             email => 'kojo@example.com', message => 'Do you cover Kasoa?');
select throws_ok(
  $$ select public.submit_enquiry(enquiry_type => 'contact', full_name => 'Kojo', consent_given => true,
                                  email => 'kojo@example.com', message => 'Do you cover Kasoa?') $$,
  '22023', null, 'the identical contact message is refused');
select isnt(
  public.submit_enquiry(enquiry_type => 'contact', full_name => 'Kojo', consent_given => true,
                        email => 'kojo@example.com', message => 'Also, what are your prices?'),
  null, 'a different follow-up message is accepted');

select * from finish();
