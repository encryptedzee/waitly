export const THEME_KEY='waitly-appearance';
// Preserve explicit appearance preferences.
export function normalizeTheme(value){return value==='light'?'light':'dark'}
export function resolveTheme(preference){return normalizeTheme(preference)}
export const themeColor=preference=>normalizeTheme(preference)==='dark'?'#151618':'#f6f4fc';
export const themeBootstrap="document.documentElement.dataset.theme='dark';try{if(localStorage.getItem('waitly-appearance')==='light')document.documentElement.dataset.theme='light';}catch(e){}";
