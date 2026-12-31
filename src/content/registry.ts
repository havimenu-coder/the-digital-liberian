/**
 * Editable website sections ("content blocks"). Each section has a key, the page it
 * belongs to, its fields, and DEFAULTS that are exactly the text the site shows today.
 * Until a section is published in Admin -> Website Content, visitors see the defaults,
 * so adding a section here never changes the live site by itself.
 */
export type FieldType = 'text' | 'textarea' | 'url' | 'image' | 'list';

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  help?: string;
  /** For 'list': the label of one item. */
  itemLabel?: string;
}

export interface SectionDef {
  key: string;
  page: string;
  /** Public address of the page, used for "Preview". */
  path: string;
  label: string;
  fields: FieldDef[];
  defaults: Record<string, string | string[]>;
}

export const CONTENT_SECTIONS: SectionDef[] = [
  {
    key: 'contact.hero',
    page: 'Contact',
    path: '/contact',
    label: 'Page header',
    fields: [
      { name: 'eyebrow', label: 'Small heading above the title', type: 'text' },
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'intro', label: 'Introduction', type: 'textarea' },
    ],
    defaults: {
      eyebrow: 'Direct Inquiries & Collaboration',
      title: 'Connect With The Digital Librarian',
      intro: 'Have a problem worth solving? Reach out directly to book a consultation, discuss partnerships, or invite Sylvester to speak.',
    },
  },
  {
    key: 'contact.form',
    page: 'Contact',
    path: '/contact',
    label: 'Contact form',
    fields: [
      { name: 'eyebrow', label: 'Small heading', type: 'text' },
      { name: 'title', label: 'Form title', type: 'text' },
      { name: 'subjects', label: 'Inquiry categories (dropdown)', type: 'list', itemLabel: 'Category',
        help: 'Links elsewhere on the site can pre-select a category with /contact?subject=…' },
      { name: 'successTitle', label: 'Message after sending', type: 'text' },
    ],
    defaults: {
      eyebrow: 'Direct Response',
      title: 'GET IN TOUCH WITH ME OR MY TEAM',
      subjects: [
        'General Inquiry',
        'Library and Information Solutions Inquiry',
        'Media (Photography/Videography) Service Inquiry',
        'Partnership Inquiry',
        'Invite/Book me for an Event',
        'Feedback',
      ],
      successTitle: 'Message Sent Successfully!',
    },
  },
  {
    key: 'contact.profile',
    page: 'Contact',
    path: '/contact',
    label: 'Founder card',
    fields: [
      { name: 'name', label: 'Name', type: 'text' },
      { name: 'role', label: 'Role', type: 'text' },
    ],
    defaults: {
      name: 'Sylvester Israel Ebhonu',
      role: 'Founder & Head of E-Services',
    },
  },
  {
    key: 'contact.channels',
    page: 'Contact',
    path: '/contact',
    label: 'Fast response channels',
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'whatsappLabel', label: 'WhatsApp: label', type: 'text' },
      { name: 'whatsappUrl', label: 'WhatsApp: link', type: 'url', help: 'e.g. https://wa.me/message/…' },
      { name: 'phoneLabel', label: 'Phone: label', type: 'text' },
      { name: 'phone', label: 'Phone number', type: 'text' },
      { name: 'emailLabel', label: 'Email: label', type: 'text' },
      { name: 'email', label: 'Email address', type: 'text' },
    ],
    defaults: {
      heading: 'Fast Response Channels',
      whatsappLabel: 'Chat on WhatsApp (Direct Link)',
      whatsappUrl: 'https://wa.me/message/VV5A32BESJYHC1',
      phoneLabel: 'Phone Call',
      phone: '07030413987',
      emailLabel: 'Direct Email',
      email: 'didigitallibrarian@gmail.com',
    },
  },
];

/** Footer. Contact details, social links, tagline and copyright stay in Admin -> Settings. */
const FOOTER_SECTIONS: SectionDef[] = [
  {
    key: 'footer.brand',
    page: 'Footer',
    path: '/',
    label: 'Logo and follow heading',
    fields: [
      { name: 'logo', label: 'Footer logo (for the dark background)', type: 'image' },
      { name: 'followHeading', label: 'Heading above the social links', type: 'text' },
    ],
    defaults: {
      logo: '/images/brand/the-digital-librarian-logo-dark.png',
      followHeading: "Follow Me and I'll Follow Back Immediately 👍🏽",
    },
  },
  {
    key: 'footer.links',
    page: 'Footer',
    path: '/',
    label: 'Link columns',
    fields: (['about', 'explore', 'connect'] as const).flatMap((c, i): FieldDef[] => [
      { name: `${c}Heading`, label: `Column ${i + 1}: heading`, type: 'text' },
      { name: `${c}Links`, label: `Column ${i + 1}: links`, type: 'list', itemLabel: 'Link',
        help: 'Write each link as "Label | address", for example "Blog | /blog". Use the address "whatsapp-community" for the community link in Settings.' },
    ]),
    defaults: {
      aboutHeading: 'About',
      aboutLinks: [
        'The Digital Librarian | /about',
        'Sylvester Ebhonu | /about/sylvester-ebhonu',
        'Our Team | /about/team',
        'What We Believe / Approach | /about#values',
      ],
      exploreHeading: 'Explore',
      exploreLinks: [
        'Solutions & Services | /solutions',
        'Upskilling Library | /upskilling-library',
        'TheDL Blog & Articles | /blog',
        'Our Initiatives | /initiatives',
        'Librarian Spotlight Africa | /initiatives/librarian-spotlight-africa',
        'Events & Masterclasses | /events',
      ],
      connectHeading: 'Connect',
      connectLinks: [
        'Work With TheDL | /contact',
        'Partnerships | /contact?subject=partnership',
        'Join the Community | /initiatives/upskill-connect-village',
        'WhatsApp Community | whatsapp-community',
        'Contact Form | /contact',
      ],
    },
  },
];
CONTENT_SECTIONS.push(...FOOTER_SECTIONS);

export const sectionByKey = (key: string) => CONTENT_SECTIONS.find(s => s.key === key);

export type SectionValues = Record<string, string | string[]>;

/**
 * Published (or draft) values merged over the defaults. Unknown fields and wrong types
 * are ignored, so a damaged or outdated record can never break a page.
 */
export function mergeSection(def: SectionDef, stored: unknown): SectionValues {
  const out: SectionValues = { ...def.defaults };
  if (!stored || typeof stored !== 'object') return out;
  for (const f of def.fields) {
    const v = (stored as Record<string, unknown>)[f.name];
    if (f.type === 'list') {
      if (Array.isArray(v)) {
        const items = v.map(x => String(x ?? '').trim()).filter(Boolean);
        if (items.length) out[f.name] = items;
      }
    } else if (typeof v === 'string' && v.trim() !== '') {
      out[f.name] = v;
    }
  }
  return out;
}
