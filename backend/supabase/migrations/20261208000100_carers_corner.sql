-- The Carer's Corner: a Journal category with its own page (/carers-corner),
-- a menu link under Community, and its first article.
-- Safe to run more than once: nothing is added twice.

insert into public.post_categories (slug, name, sort_order)
values ('carers-corner', 'The Carer''s Corner', 5)
on conflict (slug) do nothing;

insert into public.posts (slug, title, excerpt, category_id, author_name, cover_image_path, status, published_at, body)
select 'who-is-looking-after-the-carer',
       'Who Is Looking After the Carer?',
       'Healthcare professionals remind everyone else to rest. A nurse''s honest reflection on fatigue, sleep and why the people who care deserve care too.',
       c.id,
       'a Nurse, for Nurses and Healthcare Professionals',
       '/images/pexels/nurse-portrait-wide.jpg',
       'published',
       now(),
       $body$[
 {
  "type": "paragraph",
  "data": {
   "text": "Let's be honest: healthcare professionals are excellent at reminding everyone else to rest, eat well, take their medication and look after their health. But when it comes to looking after ourselves? That's a completely different story!\n\nWe can spend an entire shift reminding patients to get enough sleep, only to go home and survive on three hours of rest, a cup of coffee and the determination to make it through another day.\n\nSound familiar?\n\nWhether you are a nurse, doctor, healthcare assistant, midwife, social care professional or caregiver, one thing is certain: caring for others is demanding work. It requires physical energy, emotional strength, patience, concentration and a great deal of compassion.\n\nBut here is a question we don't ask ourselves often enough: Who is looking after the person doing all the caring?"
  }
 },
 {
  "type": "heading",
  "data": {
   "text": "The Nurse Is Human Too!"
  }
 },
 {
  "type": "paragraph",
  "data": {
   "text": "Somehow, there is an unspoken expectation in healthcare that we must always be strong, available, patient and ready to help. We are expected to smile through difficult shifts, manage emergencies, comfort distressed families, complete documentation, administer medication safely and still remember to drink enough water.\n\nAnd let's not even talk about those shifts when you finally sit down to have lunch, only to hear your name being called!\n\nBut behind every uniform is a human being who gets tired, feels overwhelmed, experiences stress and needs time to recharge.\n\nBeing a good healthcare professional does not mean sacrificing your health to prove your dedication. You are not a machine, and even machines need maintenance!"
  }
 },
 {
  "type": "heading",
  "data": {
   "text": "What Happens When We Don't Rest?"
  }
 },
 {
  "type": "paragraph",
  "data": {
   "text": "Rest is not laziness. It is a biological necessity.\n\nWhen we consistently deprive ourselves of adequate sleep and recovery time, our bodies and minds begin to suffer."
  }
 },
 {
  "type": "list",
  "data": {
   "items": [
    "Concentration: making it harder to remain focused during clinical tasks.",
    "Decision-making: affecting our ability to think clearly and respond appropriately.",
    "Emotional wellbeing: making us more irritable, anxious, overwhelmed or emotionally exhausted.",
    "Physical health: affecting immune function, recovery and general wellbeing.",
    "Patient safety: fatigue can increase the risk of mistakes and compromise the quality of care."
   ],
   "heading": "Prolonged fatigue can affect:"
  }
 },
 {
  "type": "paragraph",
  "data": {
   "text": "As healthcare professionals, we understand that patient safety is paramount. But protecting patients also means recognising that the wellbeing of healthcare workers matters."
  }
 },
 {
  "type": "heading",
  "data": {
   "text": "What Does the Research Tell Us?"
  }
 },
 {
  "type": "paragraph",
  "data": {
   "text": "This is not simply about feeling tired after a long shift. There are real health and workplace concerns associated with inadequate rest.\n\nFindings from the 2008 Ghana Demographic and Health Survey indicated that 18% of men and 13% of women reported sleeping for fewer than seven hours daily.\n\nFurthermore, research involving nurses in two Ghanaian hospitals reported fatigue levels of 68.9% and 83.5%, highlighting the significant burden of occupational fatigue among healthcare professionals.\n\nThese findings remind us that fatigue deserves serious attention. It should not be treated as a badge of honour or an unavoidable part of being a dedicated nurse.\n\nThe general recommendation for adults is to aim for at least seven hours of sleep each night, although individual needs may vary."
  }
 },
 {
  "type": "list",
  "data": {
   "items": [
    "1. Make sleep a priority. Your body needs time to recover. Where possible, establish a consistent sleep routine and protect your rest periods, particularly after demanding shifts.",
    "2. Take your breaks. A break is not a sign that you are not hardworking. Eat your lunch, drink some water, stretch your legs and give your mind a chance to reset.",
    "3. Learn to ask for help. You do not have to carry every responsibility alone. Teamwork means supporting one another, sharing responsibilities and recognising when someone needs assistance.",
    "4. Make time for life outside healthcare. Remember the person you were before the uniform! Enjoy your family, friends, hobbies, music, laughter and the little things that bring you happiness.",
    "5. Recognise when you are struggling. Persistent exhaustion, emotional distress and feeling overwhelmed should not be ignored. Speak to someone you trust and seek appropriate professional support when needed."
   ],
   "heading": "Five Gentle Reminders for Every Nurse and Healthcare Professional"
  }
 },
 {
  "type": "heading",
  "data": {
   "text": "Dear Nurse, You Deserve Care Too!"
  }
 },
 {
  "type": "paragraph",
  "data": {
   "text": "We entered healthcare because we wanted to make a difference in people's lives. We wanted to comfort, support, heal and care for others.\n\nBut somewhere along the way, we must remember that our own wellbeing matters too.\n\nYou cannot continuously pour from an empty cup. And no, another cup of coffee is not always the answer!\n\nRest is not a reward for finishing all your responsibilities. In healthcare, there will always be another patient, another shift, another task and another person who needs support.\n\nGive yourself permission to pause.\n\nTake that rest day. Enjoy your sleep. Spend time with the people you love. Laugh a little louder. Do something that has absolutely nothing to do with healthcare!\n\nRemember: You are a healthcare professional, but you are also a human being. Your health matters. Your happiness matters. Your rest matters.\n\nBecause the people who dedicate their lives to caring for others deserve to be cared for too."
  }
 },
 {
  "type": "cta_band",
  "data": {
   "heading": "A question for my fellow healthcare professionals: when was the last time you genuinely rested without feeling guilty?",
   "text": "Let's start a conversation. Share your experiences, your challenges and the little things you do to recharge. Look after yourself. Your patients need your skills, but you deserve your own compassion too!",
   "buttons": [
    {
     "label": "Share your experience",
     "href": "/contact?topic=contact&subject=The%20Carer%27s%20Corner"
    },
    {
     "label": "Visit the Wellbeing Hub",
     "href": "/wellbeing"
    }
   ]
  }
 },
 {
  "type": "paragraph",
  "data": {
   "text": "Chase Care Services – Training with Compassion, Delivering Excellence."
  }
 }
]$body$::jsonb
from public.post_categories c
where c.slug = 'carers-corner'
on conflict (slug) do nothing;

-- Menu: "The Carer's Corner" next to "News & Blog" under Community.
insert into public.navigation_items (menu, label, href, parent_id, sort_order)
select n.menu, 'The Carer''s Corner', '/carers-corner', n.parent_id, n.sort_order + 1
from public.navigation_items n
where n.menu = 'main' and n.href = '/journal'
  and not exists (select 1 from public.navigation_items x where x.menu = 'main' and x.href = '/carers-corner')
limit 1;
