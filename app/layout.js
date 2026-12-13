import './globals.css';
import './theme.css';
import './redesign.css';
import {themeBootstrap} from '../lib/theme.mjs';
export const metadata={title:'Waitly — From request to result',description:'Create requests, collect responses and track outcomes in one workspace.',manifest:'/manifest.webmanifest',icons:{icon:'/waitly-mark.svg',apple:'/icon-192.png'},appleWebApp:{capable:true,title:'Waitly',statusBarStyle:'default'}};
export const viewport={themeColor:[{media:'(prefers-color-scheme: light)',color:'#f5f7fb'},{media:'(prefers-color-scheme: dark)',color:'#111b30'}]};
export default function RootLayout({children}) {return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeBootstrap}}/></head><body>{children}</body></html>}
