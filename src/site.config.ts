// Everything personal on the site lives here. Leave a field as '' to hide it.

export const site = {
  name: 'Brian Voit',
  url: 'https://www.brianvoit.com',
  description:
    'Brian Voit builds small, useful tools: browser extensions, a daily poker trainer, games, and photography. Based in Minnesota.',

  // Hero
  intro:
    'I build small, useful tools: browser extensions that pull marketing data into one place, a daily poker trainer, and games to play with friends.',
  openTo: '', // e.g. 'freelance projects'. Shows as a green pill in the hero.

  // Photography section on the home page
  photographyIntro: '', // one line about what you shoot

  // Links
  email: '', // e.g. 'hello@brianvoit.com'. Shows the "Email me" button.
  linkedin: '', // full URL. Shows the "LinkedIn" button.
  github: 'https://github.com/brianvoit',
  opinions: 'https://bittersunshine.com',
  moreWork: 'https://github.com/brianvoit?tab=repositories',
};

export type Project = {
  name: string;
  description: string;
  href: string;
  cta: string;
};

// "Latest Work" on the home page, in order. Colors rotate terracotta → sage → mustard.
export const projects: Project[] = [
  {
    name: 'Run Out',
    description:
      'Daily poker trainer. Play real hands from pre-flop to the river and get every decision graded and explained.',
    href: 'https://run-out-xi.vercel.app',
    cta: 'Play it',
  },
  {
    name: 'Marketing Inspector',
    description:
      'On-page SEO, Search Console, Analytics, Google Ads, rank tracking, backlinks and Core Web Vitals in one Firefox panel.',
    href: 'https://github.com/brianvoit/SEO-Plugin',
    cta: 'Source',
  },
  {
    name: "World Cup Pick'Em",
    description:
      'A head-to-head prediction game for two friends. Draft-style picks for every fixture, with points that escalate to the Final.',
    href: 'https://github.com/brianvoit/match-duel',
    cta: 'Source',
  },
];
