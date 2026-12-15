import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {publicPlans,publicSolutions} from '../lib/public-discovery.mjs';import {solutionFromHash} from '../lib/solution-discovery.mjs';import {plusPricing} from '../lib/plus-policy.mjs';import {businessPricing} from '../lib/business-policy.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('public landing uses existing solution routes and canonical plan amounts',()=>{for(const s of publicSolutions)assert.equal(solutionFromHash(s.href),s.kind);assert.equal(new Set(publicSolutions.map(s=>s.kind)).size,publicSolutions.length);assert.deepEqual(publicPlans.map(p=>p.price),[0,plusPricing.monthlyMinor/100,businessPricing.monthlyMinor/100]);assert.equal(publicSolutions.find(s=>s.kind==='affiliate').requirement,'Business');assert.equal(publicSolutions.find(s=>s.kind==='survey').requirement,'Plus to publish');assert.equal(publicPlans[2].href,'#business')});
test('public landing is isolated from authenticated routes and does not initiate checkout',()=>{const page=read('app/page.js'),landing=read('app/public-landing.js'),css=read('app/public-landing.css');assert.match(page,/view==='home'&&!creatorReady&&<PublicLanding\/>/);assert.match(page,/view==='home'&&!creatorReady\?' ft-landing-shell '/);assert.match(landing,/Private preview/);assert.match(landing,/<RelayStory\/>/);assert.match(read('app/relay-story.js'),/Example workflow/);assert.match(landing,/id="wl-solutions"/);assert.match(landing,/id="wl-pricing"/);assert.doesNotMatch(landing,/api\/polar|fetch\(|PhotoSolutions/);assert.match(css,/var\(--font-manrope\)/);assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/data-theme="dark"/);assert.match(css,/data-ambient-motion="paused"/);assert.match(read('app/layout.js'),/import '\.\/public-landing\.css'/);});

test('launch messaging explains actual measured distribution without implying tracking outside Fultrail',()=>{
 const page=read('app/public-landing.js'),studio=read('app/collection-studio.js');
 assert.match(page,/eligible reusable collection/);assert.match(page,/voluntary forwarding/);assert.match(page,/not confirmed message deliveries or verified people/);assert.match(page,/never sends messages automatically/);
 assert.match(studio,/Enable Fultrail Relay/);assert.match(studio,/No contacts accessed, no automatic messages/);
 assert.deepEqual(publicPlans.map(p=>p.price),[0,5,9.99]);
 assert.match(read('app/relay-panel.js'),/Open the Share tab for channel-specific tracked links/);
});

test('storytelling is illustrative, local and does not expose a fake live link or make provider calls',()=>{
 const story=read('app/relay-story.js'),landing=read('app/public-landing.js'),css=read('app/public-landing.css');
 assert.match(story,/Illustrative data/);assert.match(story,/No messages sent/);assert.match(story,/aria-pressed/);assert.match(story,/Replay example/);
 assert.doesNotMatch(story,/fetch\(|setInterval\(|setTimeout\(|\/api\/|https:\/\//);
 assert.match(landing,/<RelayStory\/>/);assert.match(landing,/id="wl-how"/);
 assert.match(css,/prefers-reduced-motion:reduce\)\{\.ft-story-explanation\{animation:none/);
 assert.match(css,/data-ambient-motion="paused"\] \.ft-story-explanation/);
});
