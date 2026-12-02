// Everything personal on the site lives here. Leave a field as '' to hide it.

export const site = {
  name: 'Brian Voit',
  url: 'https://www.brianvoit.com',

  // Home page title tag and meta description (search results and link previews)
  title: 'Brian Voit · Small, Useful Tools & Games from Minnesota',
  description:
    'Brian Voit builds small, useful tools: a Firefox marketing panel, a daily poker trainer, and games to play with friends. Made in Minnesota.',

  // Hero
  intro:
    "I'm a digital marketer who builds the tools I wish already existed: a browser panel that puts SEO and ad data in one view, a daily poker trainer, and games to play with friends.",
  openTo: '', // e.g. 'freelance projects'. Shows as a green pill in the hero.

  // Latest Work
  workIntro: 'Side projects, shipped. Some you can play, all you can read.',

  // Photography section on the home page
  photographyIntro: '', // e.g. 'I photograph Minnesota state parks and the places in between.'

  // Say hi!
  contactIntro:
    'Got a project, an idea for a tool, or a poker hand you want to argue about? Send me an email. I read everything.',

  // Links
  email: 'contact@brianvoit.com', // Shows the "Email me" button.
  linkedin: '', // full URL. Shows the "LinkedIn" button.
  github: 'https://github.com/brianvoit',
  opinions: 'https://bittersunshine.com',
  moreWork: 'https://github.com/brianvoit?tab=repositories',
};

export type Project = {
  name: string;
  type: string; // short label above the name, e.g. 'Web app'
  description: string;
  href: string;
  cta: string;
};

// "Latest Work" on the home page, in order. Colors rotate terracotta → sage → mustard.
export const projects: Project[] = [
  {
    name: 'Run Out',
    type: 'Web app',
    description:
      'A daily poker trainer. Play a real hand from pre-flop to the river, then see every decision graded and explained.',
    href: 'https://run-out-xi.vercel.app',
    cta: "Play today's hand",
  },
  {
    name: 'Marketing Inspector',
    type: 'Firefox extension',
    description:
      'On-page SEO, Search Console, GA4, Google Ads, rank tracking, backlinks and Core Web Vitals, all in one Firefox panel. One tab instead of twelve.',
    href: 'https://github.com/brianvoit/SEO-Plugin',
    cta: 'View source',
  },
  {
    name: "World Cup Pick'Em",
    type: 'Web game',
    description:
      'A head-to-head prediction game for two friends. Draft your picks for every fixture, and the points escalate all the way to the Final.',
    href: 'https://github.com/brianvoit/match-duel',
    cta: 'View source',
  },
];
