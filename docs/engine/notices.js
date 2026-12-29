// Built from src/notices.ts by scripts/build-web.mjs. Only the types are gone.
// The one real recall this demo stands on, copied from two CPSC notices. Read in a browser on 29 December 2026 and checked against the CPSC's own API.
// The store, its customers and what they say are made up (src/world.ts).
                                           

export const REAL_AND_MADE_UP = 'The recall is real: its dates, models, serial codes and remedy come from CPSC notices 16-003 and 18-013. The store, its customers and everything they say are made up, and nothing is sent.';
export const FIRST = {
  number: '16-003', day: '2015-10-01', url: 'https://www.cpsc.gov/Recalls/2015/bsh-home-appliances-recalls-dishwashers', units: 'About 149,000',
  title: 'BSH Home Appliances Recalls Dishwashers',
  remedy: 'Consumers should immediately stop using the dishwasher and contact BSH Home Appliances for a free inspection and repair.',
  where: "Model and serial numbers are located on the top side of the dishwashers' inner door panels.",
};
export const WIDER = {
  number: '18-013', day: '2017-10-20', url: 'https://www.cpsc.gov/Recalls/2018/BSH-Home-Appliances-Expands-Recall-of-Dishwashers', units: 'About 408,000',
  title: 'BSH Home Appliances Expands Recall of Dishwashers Due to Fire Hazard',
  remedy: 'Consumers should immediately stop using the recalled dishwashers and contact BSH Home Appliances for a free inspection and repair.',
  where: 'The model and serial numbers are printed inside the dishwasher either on the top of the dishwasher inner door panel or on the side of the dishwasher panel.',
};
const list = (s        ) => s.split(' ');
/** The table of 16-003, row by row. Four models that begin with 630 have another kind of serial number, so they are not in it: see OTHER_SERIALS. */
export const TABLE_2015        = [
  { models: list('SGE63E SGV63E SHE68E SHE7ER SHE8ER SHE9ER SHE9PT SHV58E SHV68E SHV7ER SHV9ER SHV9PT SHX58E SHX5ER SHX68E SHX7ER SHX8ER SHX9ER SHX9PT SPE5ES SPV5ES SPX5ES'), from: '8801', to: '9312' },
  { models: list('DF2417 DF2607 DF2617'), from: '8904', to: '9312' },
  { models: list('DWHD64 DWHD65'), from: '8908', to: '9312' },
];
/** The table of 18-013. It lists what was added, not what the first notice already covered. */
export const TABLE_2017        = [
  { models: list('SHE33T SHE53T SHE65T SHE68T SHE7PT SHE8PT SHP53T SHP65T SHP7PT SHV53T SHV68T SHV7PT SHV8PT SHX53T SHX65T SHX68T SHX7PT SHX8PT'), from: '9209', to: '9403' },
  { models: list('SGE53U SGE63E SGE68U SGV63E SGX68U SHE9PT SHV9PT SHX5ER SHX7ER SHX9PT SPE5ES SPE53U SPE68U SPV5ES SPX5ES SPX68U'), from: '9401', to: '9501' },
  { models: list('DF2417 DF2607 DF2617'), from: '9401', to: '9501' },
  { models: list('JDB9600CWS JDB9600CWP JDB9600CWX'), from: '9404', to: '9501' },
  { models: ['DWHD44'], from: '9209', to: '9403' },
  { models: list('DWHD64 DWHD65'), from: '9401', to: '9501' },
];
/** Marked with a star in 18-013: "The date range was expanded for these models." */
export const STARRED = list('SGE63E SGV63E SHE9PT SHV9PT SHX5ER SHX7ER SHX9PT SPE5ES SPV5ES SPX5ES DF2417 DF2607 DF2617 DWHD64 DWHD65');
/** In 16-003 with "Serial # beginning with 010 or 013". No FD code, so the desk sends these to the notice and never guesses. */
export const OTHER_SERIALS = list('630.13003 630.13023 630.13993 630.14003');
export const LISTED = [...new Set([...TABLE_2015, ...TABLE_2017].flatMap((r) => r.models))];

const next = (c        ) => (c.endsWith('12') ? `${Number(c.slice(0, 2)) + 1}01` : String(Number(c) + 1));
/** Both notices as one table. For a starred model the second range starts in the month after the first one ends, so the two are one range. */
export function together(a       , b       )        {
  const by = new Map                                      ();
  for (const r of [...a, ...b]) for (const m of r.models) {
    const had = by.get(m); if (!had) { by.set(m, { from: r.from, to: r.to }); continue; }
    if (next(had.to) !== r.from) throw new Error(`The two ranges of ${m} do not meet.`);
    had.to = r.to;
  }
  const rows = new Map             (); for (const [m, s] of by) { const k = `${s.from}-${s.to}`; if (!rows.has(k)) rows.set(k, { models: [], ...s }); rows.get(k) .models.push(m); }
  return [...rows.values()];
}
export const RULE_2015       = { notice: FIRST.number, rows: TABLE_2015 };
export const RULE_2017       = { notice: WIDER.number, rows: together(TABLE_2015, TABLE_2017) };
export const REAL_END = '9501', OLD_END = '9312';
/** The visitor's own what-if: the starred models end somewhere else. At FD 9501 it is the real notice and nothing else. */
export const widened = (to        )       => to === REAL_END ? RULE_2017
  : { notice: WIDER.number, whatIf: true, rows: together(TABLE_2015, TABLE_2017.flatMap((r) => { const star = r.models.filter((m) => STARRED.includes(m)), rest = r.models.filter((m) => !STARRED.includes(m)); return [...(rest.length ? [{ ...r, models: rest }] : []), ...(star.length ? [{ ...r, models: star, to }] : [])]; })) };
