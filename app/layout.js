import './globals.css';
import './theme.css';
import {themeBootstrap} from '../lib/theme.mjs';
export const metadata={title:'Waitly — From intention to outcome',description:'Create, collect and follow through in one workspace. Explore delegated work and connected business intelligence.',manifest:'/manifest.webmanifest',icons:{icon:'/waitly-mark.svg',apple:'/icon-192.png'},appleWebApp:{capable:true,title:'Waitly',statusBarStyle:'default'}};
export const viewport={themeColor:[{media:'(prefers-color-scheme: light)',color:'#ffffff'},{media:'(prefers-color-scheme: dark)',color:'#0c0c0c'}]};
export default function RootLayout({children}) {return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeBootstrap}}/></head><body>{children}</body></html>}
