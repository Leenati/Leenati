import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const DAY = 86400000;
const today = new Date().toISOString().slice(0, 10);
const dayStart = Date.parse(today + 'T00:00:00Z');
const from = new Date(dayStart - 364 * DAY).toISOString();
const to = new Date().toISOString();
const query = `query($from: DateTime!, $to: DateTime!) {
  viewer { login contributionsCollection(from:$from,to:$to) {
    totalCommitContributions restrictedContributionsCount
    contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
  } }
}`;
const raw = execFileSync('gh', ['api', 'graphql', '-f', `query=${query}`, '-f', `from=${from}`, '-f', `to=${to}`], {encoding:'utf8', maxBuffer: 8*1024*1024});
const response = JSON.parse(raw);
if (response.errors?.length) throw new Error('GitHub returned GraphQL errors; card not updated.');
const viewer = response.data?.viewer;
if (viewer?.login?.toLowerCase() !== 'leenati') throw new Error('Authenticate GitHub CLI as Leenati first.');
const c = viewer.contributionsCollection;
if (!Number.isInteger(c?.totalCommitContributions) || !c.contributionCalendar?.weeks) throw new Error('Incomplete contribution data.');
const days = new Map(c.contributionCalendar.weeks.flatMap(w => w.contributionDays).map(d => [d.date,d.contributionCount]));
const dayKey = ms => new Date(ms).toISOString().slice(0,10);
let longest = 0, run = 0;
for(let i=364;i>=0;i--){ run = (days.get(dayKey(dayStart-i*DAY)) ?? 0)>0 ? run+1 : 0; longest=Math.max(longest,run); }
let current = 0;
let i = (days.get(today) ?? 0)>0 ? 0 : 1;
while(i<365 && (days.get(dayKey(dayStart-i*DAY)) ?? 0)>0){current++;i++;}
const stats = [['COMMIT CONTRIBUTIONS', c.totalCommitContributions.toLocaleString('en-US')], ['CURRENT STREAK', `${current} days`], ['LONGEST STREAK', `${longest} days`]];
const cells=stats.map(([label,value],i)=>`<g transform="translate(${(i+.5)*1000/3} 0)"><text y="65" fill="#c4b5fd" font-size="12" letter-spacing="1.2">${label}</text><text y="109" fill="${i===1?'#5eead4':'#f5f3ff'}" font-size="35" font-weight="700">${value}</text></g>`).join('');
const note=c.restrictedContributionsCount>0?' · Some contributions are restricted; commit total may be incomplete':'';
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="174" viewBox="0 0 1000 174"><rect x="1" y="1" width="998" height="172" rx="14" fill="#0b1020" stroke="#43365f"/><g font-family="system-ui,sans-serif" text-anchor="middle"><text x="500" y="27" font-size="12" fill="#a5b4cf">LAST 365 UTC DAYS</text><path d="M333 46V119 M667 46V119" stroke="#43365f"/>${cells}<text x="500" y="150" fill="#a5b4cf" font-size="12">Updated ${today} UTC${note}</text></g></svg>\n`;
writeFileSync(new URL('../assets/activity.svg', import.meta.url), svg, 'utf8');
console.log(`Updated activity card for ${viewer.login}. Commit contributions: ${c.totalCommitContributions}; restricted contributions: ${c.restrictedContributionsCount}.`);
