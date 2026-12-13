// Three compositor-friendly shapes. No canvas, video, network or JS animation loop.
export default function AmbientBackground(){return <div className="wl-ambient" aria-hidden="true"><div className="wl-ambient-liquid wl-ambient-one"/><div className="wl-ambient-liquid wl-ambient-two"/><div className="wl-ambient-liquid wl-ambient-three"/></div>}
