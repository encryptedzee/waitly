import './globals.css';
export const metadata={title:'Waitly — From intention to outcome',description:'Organize an intention into an outcome. Create, share and track in one workspace.',manifest:'/manifest.webmanifest',icons:{icon:'/icon-192.png',apple:'/icon-192.png'},appleWebApp:{capable:true,title:'Waitly',statusBarStyle:'default'}};
export const viewport={themeColor:'#383a72'};
export default function RootLayout({children}) {return <html lang="en"><body>{children}</body></html>}
