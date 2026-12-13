import './globals.css';
import './theme.css';
import './redesign.css';
import './brand-system.css';
import {Manrope} from 'next/font/google';
const manrope=Manrope({subsets:['latin'],display:'swap',variable:'--font-manrope'});
import {themeBootstrap} from '../lib/theme.mjs';
export const metadata={title:'Waitly — From request to result',description:'Create requests, collect responses and track outcomes in one workspace.',manifest:'/manifest.webmanifest',icons:{icon:'/waitly-mark.svg',apple:'/icon-192.png'},appleWebApp:{capable:true,title:'Waitly',statusBarStyle:'default'}};
export const viewport={themeColor:[{media:'(prefers-color-scheme: light)',color:'#f6f4fc'},{media:'(prefers-color-scheme: dark)',color:'#191329'}]};
export default function RootLayout({children}) {return <html lang="en" className={manrope.variable} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeBootstrap}}/></head><body>{children}</body></html>}
