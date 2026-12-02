import type { LegalDocument } from "./types";

/**
 * Public safeguarding statement. Keep in step with the internal safeguarding policy
 * (Admin → Communications → Policies) and review it at least once a year.
 */
export const safeguardingStatement: LegalDocument = {
  slug: "safeguarding",
  title: "Safeguarding Statement",
  summary: "How Chase Care Services keeps children and adults at risk safe, and how to raise a concern.",
  version: "1.0",
  lastUpdated: "30 November 2026",
  sections: [
    {
      id: "commitment",
      heading: "Our commitment",
      blocks: [
        "Chase Care Services cares for older people, children, and adults with disabilities, autism and other additional needs, often in their own homes. Keeping them safe from abuse, neglect and exploitation is the most important thing we do. Everyone who works with us, whether employed, self-employed, volunteering or training with the ChaseCare Academy, shares this responsibility.",
        "We have zero tolerance for abuse. Every concern is taken seriously, recorded and acted on, and nobody who raises a concern in good faith will be treated unfairly for doing so.",
      ],
    },
    {
      id: "who",
      heading: "Who this covers",
      blocks: [
        {
          list: [
            "Children and young people under 18 that we care for, support at school or meet through our services and training.",
            "Adults who may be at risk because of age, illness, disability, dementia, mental health needs or their circumstances.",
            "Our care workers, staff, trainers, volunteers, learners and anyone acting on our behalf.",
          ],
        },
        "We follow Ghanaian law, including the Children's Act, 1998 (Act 560), the Domestic Violence Act, 2007 (Act 732), the Persons with Disability Act, 2006 (Act 715) and the Data Protection Act, 2012 (Act 843), and we work with the Department of Social Welfare, the Ghana Police Service and health services when someone needs protecting.",
      ],
    },
    {
      id: "safer-recruitment",
      heading: "Safer recruitment",
      blocks: [
        "Nobody works alone with a client until they have passed our checks. These include:",
        {
          list: [
            "an interview and confirmation of identity (Ghana Card or other official ID);",
            "references, including from recent employers or people who know their work with children or adults;",
            "a police clearance or other background and safeguarding checks, as applicable to the role;",
            "checks of qualifications, professional registration and right to work;",
            "a competency assessment of practical care skills before their first placement.",
          ],
        },
        "Documents such as police clearances and professional registrations are kept up to date, and our system reminds us before they expire.",
      ],
    },
    {
      id: "training",
      heading: "Training and supervision",
      blocks: [
        "Every care worker is trained in safeguarding before their first placement and refreshes it regularly. They learn to recognise the signs of abuse and neglect (physical, emotional, sexual, financial, neglect and self-neglect, and discrimination), what to do if someone tells them something worrying, and how to report it.",
        "Care workers are supervised, receive feedback on their visit reports, and can talk to the office or our wellbeing team at any time. Visit reports, incidents and concerns are reviewed by the office, and urgent concerns are flagged straight away.",
      ],
    },
    {
      id: "practice",
      heading: "Safe practice every day",
      blocks: [
        {
          list: [
            "We agree a written care plan with each client and family, and respect each person's dignity, privacy, culture and choices.",
            "Care workers record every visit. Families who use the ChaseCare Family portal can see the daily logs and the care plan.",
            "Care workers must not accept money, valuable gifts or loans, handle a client's money without an agreed written arrangement, or share their personal contact details or social media with clients.",
            "Photos or videos of clients are only taken with consent, for a care purpose, and never on personal social media.",
            "Personal and health information is shared only with people who need it to keep someone safe, and is kept securely.",
          ],
        },
      ],
    },
    {
      id: "academy",
      heading: "The ChaseCare Academy",
      blocks: [
        "Our courses include young people and students. Trainers are checked in the same way as care workers. Practical assessments are observed and carried out respectfully, and any case studies used in training are made up or fully anonymised, so no real client can be identified.",
      ],
    },
    {
      id: "concern",
      heading: "How to raise a concern",
      blocks: [
        "If someone is in immediate danger, call the emergency services first: 112, the police on 191, or the ambulance service on 193.",
        "If you are worried about anyone we care for, or about the behaviour of anyone who works with us, please tell us straight away. You can:",
        {
          list: [
            "call or WhatsApp our office (details on our Contact page) and ask for the Safeguarding Lead;",
            "email us, writing \"Safeguarding\" in the subject line;",
            "care workers can also use the incident report in the My ChaseCare app, or speak to the office or the wellbeing team.",
          ],
        },
        "You do not need proof, and you do not need to be sure. Tell us what you saw or heard, when, and who was involved. We will listen, act to keep the person safe, and let you know what happens next where we can.",
      ],
    },
    {
      id: "what-we-do",
      heading: "What we do when there is a concern",
      blocks: [
        {
          list: [
            "Make sure the person is safe, including calling the emergency services if needed.",
            "Record the concern accurately, with the date, time and the words used.",
            "Our Designated Safeguarding Lead decides what action is needed. This may include removing a worker from a placement while we look into it, informing the family, and referring to the Department of Social Welfare, the police (including the Domestic Violence and Victim Support Unit) or health services.",
            "Share information only with people who need it to protect the person, as the law allows.",
            "Learn from what happened and change how we work where needed.",
          ],
        },
      ],
    },
    {
      id: "whistleblowing",
      heading: "Speaking up (whistleblowing)",
      blocks: [
        "Anyone who works with us can raise a concern about poor practice or wrongdoing, including about a manager. If you feel you cannot raise it with the person concerned, contact the Safeguarding Lead or the Chase Care directors directly. You will be protected from blame or unfair treatment for raising a genuine concern.",
      ],
    },
    {
      id: "review",
      heading: "Reviewing this statement",
      blocks: [
        "We review this statement and our safeguarding policy at least once a year, and after any serious incident or change in the law. The latest version, with the date it was updated, is always on this page. Our Privacy Policy explains how we handle personal information.",
      ],
    },
  ],
};
