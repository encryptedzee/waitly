import test from 'node:test';
import assert from 'node:assert/strict';
import {noticeText,noticeTone} from '../lib/notices.mjs';
test('notice types have clear language',()=>{assert.equal(noticeText('overdue'),'Deadline passed');assert.equal(noticeText('completed'),'Outcome completed');assert.equal(noticeText('unknown'),'Activity update')});
test('notices communicate completion and deadlines distinctly',()=>{assert.equal(noticeTone('completed'),'positive');assert.equal(noticeTone('due_soon'),'attention');assert.equal(noticeTone('cancelled'),'neutral')});
