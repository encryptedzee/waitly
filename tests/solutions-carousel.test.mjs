import test from 'node:test';
import assert from 'node:assert/strict';
import {nextSolution} from '../lib/solutions-carousel.mjs';
test('carousel advances and wraps across distinct positions',()=>{const p=[0,250,500,500];assert.equal(nextSolution(p,0,1),1);assert.equal(nextSolution(p,250,1),2);assert.equal(nextSolution(p,500,1),0);assert.equal(nextSolution(p,0,-1),3);assert.equal(nextSolution(p,500,-1),1);assert.equal(nextSolution([],0,1),0)});

import {readFileSync} from 'node:fs';
test('landing uses compact editorial discovery while legacy gallery remains motion safe',()=>{
 const home=readFileSync(new URL('../app/manual-home.js',import.meta.url),'utf8');
 const landing=readFileSync(new URL('../app/page.js',import.meta.url),'utf8');
 const gallery=readFileSync(new URL('../app/photo-solutions.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../app/editorial-photography.css',import.meta.url),'utf8');
 assert.doesNotMatch(home,/<PhotoSolutions|<ExperienceArt/);
 assert.match(landing,/<PublicLanding\/>/);assert.doesNotMatch(landing,/<PhotoSolutions/);
 assert.doesNotMatch(home+landing,/<SolutionsCarousel/);
 assert.match(home,/href="#services"/);
 assert.match(gallery,/onClick=\{\(\)=>onChoose\(route,example\)\}/);
 assert.match(gallery,/IntersectionObserver/);
 assert.doesNotMatch(gallery,/setInterval|scrollTo\(/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/data-ambient-motion="paused"/);
});
