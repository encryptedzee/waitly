export const THEME_KEY='waitly-appearance';
export function normalizeTheme(value){return ['system','light','dark'].includes(value)?value:'system'}
export function resolveTheme(preference,systemDark){return normalizeTheme(preference)==='system'?(systemDark?'dark':'light'):normalizeTheme(preference)}
export const themeBootstrap="try{var t=localStorage.getItem('waitly-appearance');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;}catch(e){}";
