/**
 * Copy for the seven-chapter story (src/components/story/Story.astro).
 * Facts come from the company and system records. A case with no measured
 * result carries `toMeasure` until the number exists.
 */
export const CHAPTERS = [
  { id: 'thesis', label: 'What I do' },
  { id: 'companies', label: 'Companies' },
  { id: 'method', label: 'Method' },
  { id: 'cases', label: 'Case files' },
  { id: 'tools', label: 'Working tools' },
  { id: 'roadmap', label: 'Now and next' },
  { id: 'doors', label: 'Work with me' },
] as const;

/** The hard part of each business, keyed by company record. */
export const HARD_PART: Record<string, string> = {
  'mcleans-hearth': 'Estimates and invoices were written by hand.',
  'silver-properties-group': 'Every deal carries its own file of contracts, disclosures and dates.',
  reduced: 'A price needs the size of the load, and the load is at the customer’s house.',
  'rosecloud-design': 'A deck design has to pass the county code before anyone builds it.',
  antlerthorne: 'One product line has to stay in step across four sales channels.',
  'agency-interregnum': 'AI models were doing file work that a plain script does better.',
};

export const METHOD_CASES = ['A hauling quote', 'A deck permit', 'A file archive'] as const;

export const METHOD_STEPS: { name: string; does: string; cases: [string, string, string] }[] = [
  {
    name: 'Embed',
    does: 'Work inside the business.',
    cases: ['Reduced: trucks, crews and disposal runs.', 'RoseCloud Design: residential drawings and permits.', 'Agency Interregnum: 2,177 technical PDFs and years of notes.'],
  },
  {
    name: 'Map the work',
    does: 'Write down each step and who does it.',
    cases: ['Load, stairs, haul distance, disposal fee, crew.', 'Code check, permit sketch, setbacks on the plat.', 'Listing, de-duplicating, link checks, research feeds.'],
  },
  {
    name: 'Find the constraint',
    does: 'Name the one step that holds up the rest.',
    cases: ['Nobody can price a load they have not seen.', 'The code check comes first, and everything waits on it.', 'AI models were paid to count and list files.'],
  },
  {
    name: 'Ship the smallest system',
    does: 'Build only what removes that step.',
    cases: ['A photo quote form and one fixed set of pricing rules.', 'A planner that tests the design as it is drawn.', 'Scripts for routine work. AI models for judgment only.'],
  },
  {
    name: 'Hand over',
    does: 'Leave it with the people who use it.',
    cases: ['Requests arrive in the job queue with photos attached.', 'A sketch comes out for a person to review.', 'One health check covers 5,122 links in under 2 seconds.'],
  },
];

export interface CaseFile {
  title: string;
  company: string;
  headline: string;
  situation: string;
  constraint: string;
  system: string;
  result?: string;
  toMeasure?: string;
  transfer: string;
  href: string;
  linkLabel: string;
}

export const CASE_FILES: CaseFile[] = [
  {
    title: 'Regnum OS',
    company: 'Agency Interregnum',
    headline: 'AI usage fell by more than 90%.',
    situation: 'Sixteen older note collections and 2,177 technical PDFs, merged into one knowledge base.',
    constraint: 'AI models were reading whole folders to answer questions a script can answer: how many, how big, which links are broken.',
    system: 'Five tiers. Scripts take the routine work at no cost. An AI model is called only where a task needs judgment.',
    result: 'Over 90% less AI usage. 5,122 links checked in under 2 seconds.',
    transfer: 'Any office with a large archive and a growing AI bill.',
    href: '/portfolio/regnum-agent-ops/',
    linkLabel: 'Open the file',
  },
  {
    title: 'OneNote editor',
    company: 'Reduced',
    headline: 'An assistant edits one block and leaves the rest of the page alone.',
    situation: 'Field notebooks in OneNote: job notes, checklists, tables and ink drawings.',
    constraint: 'Ordinary tools rewrite the whole page. That destroys the ink and breaks the tables.',
    system: 'Twelve commands that read a notebook as an outline, change one block in place and show each change before it is written.',
    toMeasure: 'Minutes saved per job.',
    transfer: 'Any business that keeps live records in OneNote.',
    href: '/portfolio/onenote-mcp/',
    linkLabel: 'Open the file',
  },
  {
    title: 'Deck permit planner',
    company: 'RoseCloud Design',
    headline: 'Draw the deck and see at once if it meets the county code.',
    situation: 'A residential deck in Loudoun County, Virginia has to meet the prescriptive code and stay inside the lot’s setbacks.',
    constraint: 'The code check, the permit sketch and the setback drawing depend on the same dimensions. One change reopens all three.',
    system: 'One planner. Set the size, and it checks the framing, draws the permit sketch and overlays the setbacks.',
    toMeasure: 'Hours per permit packet, by hand and with the planner.',
    transfer: 'Other counties, and other structures with a written code.',
    href: '/?spec=rcd3',
    linkLabel: 'Use the planner',
  },
  {
    title: 'Operations platform',
    company: 'Reduced',
    headline: 'The customer sends photos and the request lands in the job queue.',
    situation: 'A hauling and junk removal company with trucks and crews on the road.',
    constraint: 'A price depends on the load, the stairs, the distance and the disposal fee. Most of that is known only at the house.',
    system: 'A website that takes the job and its photos, records for every job, and fixed pricing rules that give the same price every time.',
    toMeasure: 'Time from request to quote.',
    transfer: 'Any trade that prices work from a site visit.',
    href: '/portfolio/reduced-ops-platform/',
    linkLabel: 'Open the file',
  },
];

export const TOOLS = [
  { id: 'rcd3', name: 'Deck planner', decision: 'Can this deck be permitted as drawn?', company: 'RoseCloud Design' },
  { id: 'term', name: 'Hauling quote calculator', decision: 'What does this job cost?', company: 'Reduced' },
  { id: '3d', name: '3D model viewer', decision: 'Is this model ready to show a client?', company: 'Agency Interregnum' },
] as const;

export const ROADMAP_COLUMNS = ['Now', 'Mid 2027', '2028'] as const;

export const ROADMAP: { track: string; now: string; next: string; target: string }[] = [
  {
    track: 'Forward deployed engineering',
    now: 'Systems shipped inside my own companies.',
    next: 'Two or three outside engagements with written results.',
    target: 'One repeatable engagement with a fixed scope and price.',
  },
  {
    track: 'AI tools',
    now: 'Regnum OS and the OneNote editor in use.',
    next: 'The OneNote editor released for outside users.',
    target: 'A toolkit other field businesses run.',
  },
  {
    track: 'Architecture and real estate',
    now: 'Brokerage work, and a deck planner for one county.',
    next: 'More structure types and more counties.',
    target: 'A permit and feasibility product for builders.',
  },
  {
    track: 'Hauling and field service',
    now: 'Reduced and McLean’s Hearth, each with its own systems.',
    next: 'One shared core for quotes, schedules and records.',
    target: 'The same core running at other haulers and trades.',
  },
  {
    track: 'Environmental',
    now: 'Hauling and disposal work at Reduced.',
    next: 'One published study on waste diversion.',
    target: 'Diversion reports for haulers and municipalities.',
  },
  {
    track: 'Cloud',
    now: 'Ten study tracks open across AWS, Azure, GCP, Kubernetes and Linux.',
    next: 'Volume 1 written up, with dated notes.',
    target: 'A public infrastructure repository and a certification.',
  },
  {
    track: 'Ventures',
    now: 'RoseCloud Design and Antlerthorne in rollout.',
    next: 'One venture with a co-founder seat open.',
    target: 'New companies started from systems that already work.',
  },
];

export const DOORS = [
  {
    name: 'Contract',
    gives: 'I work inside your business, find the constraint and ship the system that removes it.',
    needs: 'Tell me the business, the tools in use today and what has to change.',
    cta: 'Send a brief',
    subject: 'Contract brief',
  },
  {
    name: 'Hire',
    gives: 'A forward deployed engineer who has also run the operation on the other side of the table.',
    needs: 'Tell me the role, the team and the customer it serves.',
    cta: 'Send a role',
    subject: 'Role',
  },
  {
    name: 'Co-found',
    gives: 'An operator and builder for a venture in AI, real estate, architecture, waste or the environment.',
    needs: 'Tell me the venture, its stage and the part you hold.',
    cta: 'Send a venture',
    subject: 'Venture',
  },
] as const;
