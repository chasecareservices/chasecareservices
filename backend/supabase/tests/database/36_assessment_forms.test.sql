-- Chase Care's own assessment forms are loaded as templates.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is((select count(*)::int from public.assessment_templates where kind = 'assessment' and is_active and name in (
  'Support Needs Assessment (Age 0–11)', 'Support Needs Assessment (Age 11–18)', 'Support Needs Assessment (Age 18–25)',
  'General Health and Care Needs Assessment', 'Older Person''s Comprehensive Care Assessment')), 5, 'the five Chase Care forms are in use');
select ok((select bool_and(private.valid_form_sections(sections)) from public.assessment_templates), 'every form is well formed');
select is((select count(*)::int from public.assessment_templates where is_active and name in ('Elderly Care Assessment', 'Autism Support Assessment', 'Disability Support Assessment')), 0,
  'the earlier starter forms they replace are switched off');
select ok((select bool_and(sections::text like '%"plan": "goals"%' and sections::text like '%"plan": "risks"%' and sections::text like '%"plan": "medication_notes"%')
  from public.assessment_templates where name like 'Support Needs%' or name like 'General Health%' or name like 'Older Person%'),
  'each form copies goals, risks and medication into the care plan');
select is((select jsonb_array_length(sections) from public.assessment_templates where name = 'Older Person''s Comprehensive Care Assessment'), 11, 'the older person''s form has its 11 sections');
select ok(exists (select 1 from public.care_plan_templates where service = 'general' and is_active), 'there is a care plan template for the general form');

select * from finish();
rollback;
