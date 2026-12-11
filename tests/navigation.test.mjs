import test from 'node:test';import assert from 'node:assert/strict';import {workspaceTabFromHash,workspaceHash,activeDestination,workspaceTabs} from '../lib/navigation.mjs';
test('workspace sections retain hash addresses without interpreting recipient or owner tokens',()=>{for(const tab of workspaceTabs){assert.equal(workspaceTabFromHash('#'+workspaceHash(tab)),tab)}assert.equal(workspaceTabFromHash('o=abc'),null);assert.equal(workspaceTabFromHash('manage=abc'),null);assert.equal(workspaceTabFromHash('workspace/unknown'),null);assert.equal(workspaceTabFromHash('workspace/overview'), 'overview')});
test('each screen has one primary sidebar destination',()=>{assert.equal(activeDestination('home','overview'),'compose');assert.equal(activeDestination('create','overview'),'services');assert.equal(activeDestination('workspace','overview'),'activities');assert.equal(activeDestination('workspace','created'),'activities');assert.equal(activeDestination('workspace','received'),'received');assert.equal(activeDestination('workspace','updates'),'updates');assert.equal(activeDestination('outcome','created'),null)});

test('service directory and visual templates are distinct destinations',()=>{assert.equal(activeDestination('services','overview'),'services');assert.equal(activeDestination('studio','overview'),'services');assert.equal(activeDestination('templates','overview'),'templates')});

test('plans have their own account destination',()=>assert.equal(activeDestination('plans','overview'),'plans'));

test('paid workspace previews remain under plan discovery',()=>assert.equal(activeDestination('plan-preview','overview'),'plans'));
