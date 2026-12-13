'use client';
import {useState} from 'react';
import VisualPage from '../../visual-page.js';
import SurveyPanel from '../../survey-panel.js';
import MotionToggle from '../../motion-toggle.js';
export default function PublicExperience({experience}){
 const {title,description,presentation,record,token}=experience;
 const [available,setAvailable]=useState(false);
 return <main className="waitly-app wl-public"><div className="wl-public-inner"><header className="wl-public-header"><a className="wl-brand" href="/"><img width="36" height="36" src="/waitly-mark.svg" alt=""/>Waitly</a><span className="composer-tag">Shared experience</span></header><VisualPage title={title} description={description} presentation={presentation} actionHref={record.survey.open&&available?'#waitly-response-form':null}/><SurveyPanel record={{...record,presentation}} link={token} managed={false} onRefresh={async()=>{}} onAvailabilityChange={setAvailable}/><footer className="wl-public-footer">Created with Waitly · Your response is shared with the organizer.<MotionToggle text/></footer></div></main>
}
