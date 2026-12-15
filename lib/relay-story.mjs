// Illustrative only. These are not customer records, actual messages, URLs or a
// simulator of the API. Each scene is a consistent hypothetical event sequence.
export const relayStory=Object.freeze([
 Object.freeze({id:'share',title:'Share',heading:'One activity, one original link',detail:'The owner creates a feedback collection, enables Relay and manually shares the link with Alex.',nodes:['Feedback collection ready','Waiting for Alex to open','Not yet forwarded'],counts:[0,0,0,0]}),
 Object.freeze({id:'relay',title:'Pass it on',heading:'The same activity can reach someone else',detail:'Alex opens the link, responds and chooses Pass it on. Fultrail prepares a referral link for the same collection. Alex shares it with Sam.',nodes:['Original collection unchanged','Alex responded · Relay link prepared','Waiting for Sam to open'],counts:[1,0,1,0]}),
 Object.freeze({id:'result',title:'See results',heading:'Responses come back to the owner',detail:'Sam opens Alex’s referral link and responds. The owner sees both answers and the response attributed to Relay.',nodes:['Owner receives two answers','Alex responded directly','Sam responded through Relay'],counts:[2,1,2,1]})
]);
export const relayStoryMetrics=Object.freeze(['Recorded browsers','Referred browsers','Measured responses','Responses via Relay']);
export const relayStoryActors=Object.freeze(['Creator','Alex · Recipient','Sam · Referred recipient']);
