import test from 'node:test';import assert from 'node:assert/strict';
import {previewDestination,previewSectionHref,businessSections} from '../lib/workspace-experience.mjs';
test('advanced navigation remains explicitly preview-only',()=>{assert.deepEqual(previewDestination('#preview/pro'),{plan:'pro',section:null});for(const section of businessSections)assert.deepEqual(previewDestination(previewSectionHref(section)),{plan:'business',section});for(const route of ['#preview/free','#preview/business/admin','#business','#workspace'])assert.equal(previewDestination(route),null)});
