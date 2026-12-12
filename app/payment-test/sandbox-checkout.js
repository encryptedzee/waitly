'use client';
import {useState,useRef} from 'react';
import Script from 'next/script';
export default function SandboxCheckout({token,transactionId,plan,amount}){
 const [ready,setReady]=useState(false),[error,setError]=useState('');const initialized=useRef(false);
 function init(){
  if(initialized.current)return;
  try{window.Paddle.Environment.set('sandbox');window.Paddle.Initialize({token});initialized.current=true;setReady(true)}catch{setError('Sandbox checkout could not load.')}
 }
 function open(){try{if(!initialized.current)throw Error();window.Paddle.Checkout.open({transactionId,settings:{displayMode:'overlay',successUrl:location.origin+'/#plans'}})}catch{setError('Could not open sandbox checkout.')}}
 return <main className="workspace"><section className="panel ops-panel"><span className="overline">PAYMENT SANDBOX · NO REAL MONEY</span><h1>Test {plan==='pro'?'Pro':'Business'} checkout</h1><p className="plan-price"><strong>{"$"+(amount/100).toFixed(2)}</strong> USD / month before tax</p><p>Use only Paddle sandbox test details. This test cannot activate a subscription or any paid Waitly feature. Do not enter real card details.</p><Script src="https://cdn.paddle.com/paddle/v2/paddle.js" strategy="afterInteractive" onReady={init} onError={()=>setError('Sandbox script unavailable.')}/>{error&&<p className="error" role="alert">{error}</p>}<div className="buttons"><button type="button" className="button" onClick={open} disabled={!ready}>Open test checkout</button><a className="button secondary" href="/#plans">Return to plans and verify</a></div></section></main>
}
