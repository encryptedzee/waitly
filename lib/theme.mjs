export const THEME_KEY='waitly-appearance';
// Retain the stored key and dark preference; legacy system defaults to Light.
export function normalizeTheme(value){return value==='dark'?'dark':'light'}
export function resolveTheme(preference){return normalizeTheme(preference)}
export const themeColor=preference=>normalizeTheme(preference)==='dark'?'#151618':'#f6f4fc';
export const themeBootstrap="try{document.documentElement.dataset.theme='light';if(localStorage.getItem('waitly-appearance')==='dark')document.documentElement.dataset.theme='dark';}catch(e){}";
