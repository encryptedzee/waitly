import './globals.css';
export const metadata={title:'Waitly — Outcome management',description:'Less chasing. More getting things done. Request, share and track outcomes in one workspace.',manifest:'/manifest.webmanifest',icons:{icon:'/icon-192.png',apple:'/icon-192.png'},appleWebApp:{capable:true,title:'Waitly',statusBarStyle:'default'}};
export const viewport={themeColor:'#173b32'};
export default function RootLayout({children}) {return <html lang="en"><body>{children}</body></html>}
