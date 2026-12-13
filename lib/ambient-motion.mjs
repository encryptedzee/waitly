// Ambient motion is decoration, not workflow state. A device accessibility
// preference takes priority over the optional local Waitly preference.
export const AMBIENT_MOTION_KEY='waitly-ambient-motion';
export function normalizeAmbientMotion(value){return value==='paused'?'paused':'animated'}
export function ambientMotionEnabled(value,systemReduced=false){return !systemReduced&&normalizeAmbientMotion(value)==='animated'}
export const ambientMotionBootstrap="try{if(localStorage.getItem('waitly-ambient-motion')==='paused')document.documentElement.dataset.ambientMotion='paused'}catch(e){}";
