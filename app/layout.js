import './globals.css';
import './theme.css';
import './redesign.css';
import './brand-system.css';
import './ambient-motion.css';
import AmbientBackground from './ambient-background.js';
import {ambientMotionBootstrap} from '../lib/ambient-motion.mjs';
import {Manrope} from 'next/font/google';
const manrope=Manrope({subsets:['latin'],display:'swap',variable:'--font-manrope'});
import {themeBootstrap} from '../lib/theme.mjs';
import {resolveVisualOrigin} from '../lib/visual-links.mjs';
import {genericShareCard,CARD_WIDTH,CARD_HEIGHT} from '../lib/share-card.mjs';
const generic=genericShareCard(),origin=resolveVisualOrigin(process.env);
export const metadata={metadataBase:new URL(origin),openGraph:{title:generic.title,description:generic.description,siteName:'Fultrail',type:'website',images:[{url:origin+'/share-image',width:CARD_WIDTH,height:CARD_HEIGHT,alt:'Fultrail shared activity'}]},twitter:{card:'summary_large_image',title:generic.title,description:generic.description,images:[origin+'/share-image']},title:'Fultrail — From request to result',description:'Create requests, collect responses and track outcomes in one workspace.',manifest:'/manifest.webmanifest',icons:{icon:'/waitly-mark.svg',apple:'/icon-192.png'},appleWebApp:{capable:true,title:'Fultrail',statusBarStyle:'default'}};
export const viewport={themeColor:[{media:'(prefers-color-scheme: light)',color:'#f6f4fc'},{media:'(prefers-color-scheme: dark)',color:'#191329'}]};
export default function RootLayout({children}) {return <html lang="en" className={manrope.variable} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeBootstrap+ambientMotionBootstrap}}/></head><body><AmbientBackground/>{children}</body></html>}
