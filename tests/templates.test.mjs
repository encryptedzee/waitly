import test from 'node:test';
import assert from 'node:assert/strict';
import {templates} from '../lib/templates.mjs';
import {surveyTemplates,initialQuestions,validateSurvey} from '../lib/surveys.mjs';
test('templates are unique and only supported request flows are enabled',()=>{assert.equal(new Set(templates.map(t=>t.id)).size,templates.length);assert.deepEqual(templates.filter(t=>t.ready).map(t=>t.id),['custom','approval','attendance','task','milestones','survey','feedback','poll','offer','affiliate','service','job','find_work','event','community']);for(const t of templates.filter(t=>t.ready)){assert.equal(typeof t.name,'string');assert.equal(typeof t.instructions,'string');assert.equal(typeof t.group,'boolean')}});

test('each ready outreach template has a valid editable collection',()=>{for(const id of ['offer','service','job','find_work','event','community']){const t=templates.find(v=>v.id===id);assert.ok(t?.ready);assert.equal(t.group,false);assert.ok(surveyTemplates.has(id));assert.equal(validateSurvey({questions:initialQuestions(id),target:20,relay:true,outreach:true}).outreach,true)}assert.equal(templates.find(t=>t.id==='files').ready,false)});
