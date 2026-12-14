'use client';
import VisualPage from '../../visual-page.js';
import SurveyPanel from '../../survey-panel.js';
import MotionToggle from '../../motion-toggle.js';
export default function PublicExperience({experience,source}){
 const {title,description,presentation,record,token}=experience;
 return <main className="waitly-app wl-public"><div className="wl-public-inner"><header className="wl-public-header"><a className="wl-brand" href="/"><img width="36" height="36" src="/waitly-mark.svg" alt=""/>Fultrail</a><span className="composer-tag">Shared experience</span></header><VisualPage title={title} description={description} presentation={presentation} actionHref={record.survey.open?'#waitly-response-form':null}/><SurveyPanel record={{...record,presentation}} link={token} source={source} publicPreviewId={record.outcome.id} managed={false} onRefresh={async()=>{}}/><footer className="wl-public-footer">Created with Fultrail · Your response is shared with the organizer.<MotionToggle text/></footer></div></main>
}
