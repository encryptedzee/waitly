import test from 'node:test';
import assert from 'node:assert/strict';
import {nextSolution} from '../lib/solutions-carousel.mjs';
test('carousel advances and wraps across distinct positions',()=>{const p=[0,250,500,500];assert.equal(nextSolution(p,0,1),1);assert.equal(nextSolution(p,250,1),2);assert.equal(nextSolution(p,500,1),0);assert.equal(nextSolution(p,0,-1),3);assert.equal(nextSolution(p,500,-1),1);assert.equal(nextSolution([],0,1),0)});
