import test from 'node:test';import assert from 'node:assert/strict';import {validateSurvey,validateAnswers,analyzeSurvey,initialQuestions,validResponseKey} from '../lib/surveys.mjs';
const questions=[{prompt:' Rating ',type:'choice',options:['Good','Bad']},{prompt:'Comment',type:'text',options:[]}];
test('survey validation and target rules',()=>{assert.equal(validateSurvey(undefined),null);const s=validateSurvey({questions,target:20,relay:true});assert.equal(s.questions[0].prompt,'Rating');assert.equal(s.relay,true);const named=validateSurvey({questions,target:200,relay:true},['A','B']);assert.equal(named.target,2);assert.equal(named.relay,false);assert.throws(()=>validateSurvey({questions,target:201}));assert.throws(()=>validateSurvey({questions:[{prompt:'x',type:'choice',options:['a','A']}],target:2}));assert.throws(()=>validateSurvey({questions:[],target:2}))});
test('answers validated, choice counts and text comments computed from actual rows',()=>{const q=validateSurvey({questions,target:3}).questions;assert.deepEqual(validateAnswers(q,['Good',' hello ']),['Good','hello']);assert.throws(()=>validateAnswers(q,['Unknown','x']));assert.throws(()=>validateAnswers(q,['Good','']));const result=analyzeSurvey(q,[{answers:['Good','A']},{answers:['Good','B']},{answers:['Bad','C']}]);assert.equal(result[0].answered,3);assert.deepEqual(result[0].counts,[{option:'Good',count:2},{option:'Bad',count:1}]);assert.equal(result[1].comments.length,3)});
test('templates and anonymous response key',()=>{assert.equal(initialQuestions('feedback').length,2);assert.ok(validResponseKey('a0b1c2d3-e4f5-4123-8abc-abcdefabcdef'));assert.equal(validResponseKey('x'),false)});

test('new choices preserve line breaks and enforce the 240-character limit',()=>{
 const choice='First line\n'+'A'.repeat(229);
 assert.equal(choice.length,240);
 const config={target:10,questions:[{prompt:'Choose',type:'choice',options:[choice.replace('\n','\r\n'),'Other']}]};
 const q=validateSurvey(config).questions;
 assert.deepEqual(q[0].options,[choice,'Other']);
 assert.deepEqual(validateAnswers(q,[choice]),[choice]);
 for(const [options,pattern] of [
  [[choice+'x','Other'],/Question 1, option 1.*240/],
  [[' \n ','Other'],/Question 1, option 1.*enter an answer/],
  [['Same\r\nLine','same\nline'],/Question 1.*different/]
 ])assert.throws(()=>validateSurvey({...config,questions:[{...config.questions[0],options}]}),pattern);
});

test('legacy published choices remain valid and retain their response counts',()=>{
 const legacy='A'.repeat(500);
 const q=[{prompt:'Choose',type:'choice',options:[legacy,'Other']}];
 assert.deepEqual(validateAnswers(q,[legacy]),[legacy]);
 assert.equal(analyzeSurvey(q,[{answers:[legacy]}])[0].counts[0].count,1);
});

test('long prompts and more than six options are accepted',()=>{const prompt='Question '.repeat(40);const options=Array.from({length:12},(_,i)=>'Option '+i);assert.deepEqual(validateSurvey({target:10,questions:[{prompt,type:'choice',options}]}).questions,[{prompt:prompt.trim(),type:'choice',options}]);});
