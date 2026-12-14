import test from 'node:test';
import assert from 'node:assert/strict';
import {nextSolution} from '../lib/solutions-carousel.mjs';
test('carousel advances and wraps across distinct positions',()=>{const p=[0,250,500,500];assert.equal(nextSolution(p,0,1),1);assert.equal(nextSolution(p,250,1),2);assert.equal(nextSolution(p,500,1),0);assert.equal(nextSolution(p,0,-1),3);assert.equal(nextSolution(p,500,-1),1);assert.equal(nextSolution([],0,1),0)});

import {readFileSync} from 'node:fs';
test('workspace solutions use the shared carousel and preserve existing template selection',()=>{
 const home=readFileSync(new URL('../app/manual-home.js',import.meta.url),'utf8');
 const carousel=readFileSync(new URL('../app/solutions-carousel.js',import.meta.url),'utf8');
 assert.ok(home.includes('<SolutionsCarousel variant="dashboard"'));
 assert.ok(home.includes('sectors.map(([name,icon,desc,id,example])=>[name,icon,desc,null,id,example])'));
 assert.ok(home.includes('onChoose={onChoose}'));
 assert.ok(!home.includes('className="manual-grid"'));
 assert.ok(carousel.includes('onClick={()=>onChoose(route,example)}'));
 assert.ok(carousel.includes('const INTERVAL=5000'));
});
