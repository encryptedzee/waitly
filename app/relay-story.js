'use client';
import {useState} from 'react';
import Glyph from './glyph.js';
import {relayStory,relayStoryMetrics,relayStoryActors} from '../lib/relay-story.mjs';
export default function RelayStory(){
 const [step,setStep]=useState(0),scene=relayStory[step];
 return <section className="ft-landing-demo ft-relay-story" aria-label="Illustrative example of a Fultrail workflow">
  <div className="ft-demo-head"><span><img src="/waitly-mark.svg" alt="" width="20" height="20"/> Fultrail</span><small>Example workflow</small></div>
  <div className="ft-demo-body">
   <span className="ft-landing-kicker">FOLLOW THE OUTCOME</span>
   <h2>Get customer feedback</h2>
   <p>See what happens after you share a link.</p>
   <div className="ft-story-controls" role="group" aria-label="Example stages">
    {relayStory.map((item,i)=><button key={item.id} type="button" aria-pressed={i===step} onClick={()=>setStep(i)}><span className="ft-story-step-index">{i+1}</span>{item.title}</button>)}
   </div>
   <div className="ft-story-flow" aria-label="Example activity and recipients">
    {relayStoryActors.map((actor,i)=><div key={actor} className="ft-story-node" data-current={i===step} data-reached={i<=step}><span className="ft-story-node-icon" aria-hidden="true"><Glyph name={i===0?'file':'users'} size={16}/></span><div><strong>{actor}</strong><small>{scene.nodes[i]}</small></div>{i<=step&&<span className="ft-story-node-mark" aria-hidden="true"><Glyph name="check" size={14}/></span>}</div>)}
   </div>
   <div className="ft-story-explanation" key={scene.id} role="status"><strong>{scene.heading}</strong><p>{scene.detail}</p></div>
   <div className="ft-story-metrics" aria-label="Illustrative measurement counts">
    {relayStoryMetrics.map((label,i)=><div key={label}><strong>{scene.counts[i]}</strong><small>{label}</small></div>)}
   </div>
   <div className="ft-demo-foot ft-story-foot"><span>Illustrative data · No messages sent</span><button type="button" className="text-button" onClick={()=>setStep(step===relayStory.length-1?0:step+1)}>{step===relayStory.length-1?'Replay example':'Next step →'}</button></div>
  </div>
 </section>
}
