import './globals.css';
export const metadata={title:'Waitly — Make things happen',description:'Request an outcome. Share progress. Know when it is done.',manifest:'/manifest.webmanifest',icons:{icon:'/icon-192.png',apple:'/icon-192.png'},appleWebApp:{capable:true,title:'Waitly',statusBarStyle:'default'}};
export const viewport={themeColor:'#173b32'};
export default function RootLayout({children}) {return <html lang="en"><body>{children}</body></html>}
