// Фон шапки «Обзора»: парящий остров с маяком и маршрутом к нему (свой рисунок, без текстур Minecraft/Hypixel).
// Маяк — это сайт: подсвечивает, куда идти дальше. Если задан bg (картинка), рисуем её вместо острова.
// Двигаются только маленькие слои (transform/opacity) — см. .hs-* в theme.css; в облегчённом режиме анимации один раз.
export default function HeroScene({ bg }) {
  if (bg) return <div className="hero-scene hero-shot" style={{ backgroundImage: `url(${JSON.stringify(bg)})` }} aria-hidden="true" />;
  return (
    <svg className="hero-scene" viewBox="0 0 1200 420" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="hs-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="hs-s1" /><stop offset=".62" className="hs-s2" /><stop offset="1" className="hs-s3" /></linearGradient>
        <radialGradient id="hs-glow" cx=".72" cy=".92" r=".55"><stop offset="0" className="hs-g1" /><stop offset="1" className="hs-g2" /></radialGradient>
        <linearGradient id="hs-dirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8b5a34" /><stop offset="1" stopColor="#4a2e1a" /></linearGradient>
        <linearGradient id="hs-beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#ffd25a" stopOpacity=".9" /><stop offset="1" stopColor="#ffd25a" stopOpacity="0" /></linearGradient>
        <linearGradient id="hs-fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7cc8ff" stopOpacity=".9" /><stop offset="1" stopColor="#7cc8ff" stopOpacity="0" /></linearGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#hs-sky)" />
      <rect width="1200" height="420" fill="url(#hs-glow)" />
      <g className="hs-stars" fill="#fff">
        {[[560, 40, 1.2], [640, 90, 1], [720, 30, 1.4], [820, 70, 1], [905, 25, 1.2], [990, 80, 1], [1080, 42, 1.3], [1150, 110, 1], [760, 130, .9], [1010, 150, .9], [600, 160, .8]].map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}
      </g>
      <circle className="hs-moon" cx="760" cy="64" r="22" />
      <g className="hs-clouds"><path d="M600 300h90v14h-90zM620 288h50v12h-50z" /><path d="M1020 250h120v16h-120zM1045 236h60v14h-60z" /><path d="M760 360h70v12h-70z" /></g>
      <g className="hs-far" transform="translate(0 -40)"><path d="M640 214l40-14 40 14-14 20-26 14-26-14z" /><path d="M1040 180l26-9 26 9-9 13-17 9-17-9z" /></g>
      <g className="hs-route" transform="translate(20 -44)">{[[700, 206], [728, 196], [756, 188], [784, 182], [812, 178]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3" />)}</g>
      <g transform="translate(20 -44)">
        <g className="hs-isle">
          <path d="M820 186 940 132 1060 186 940 240z" fill="#62d14b" />
          <path d="M820 186 940 132 940 150 838 194z" fill="#86e46d" opacity=".55" />
          <path d="M820 186 940 240v14L820 200z" fill="#3fa437" />
          <path d="M1060 186 940 240v14l120-54z" fill="#2e8a2a" />
          <path d="M820 200 940 254 1060 200 1046 226 1026 236 1012 262 990 274 976 306 958 318 940 352 922 316 902 300 888 270 864 254 850 230 834 222z" fill="url(#hs-dirt)" />
          <path d="M940 254 1060 200 1046 226 1026 236 1012 262 990 274 976 306 958 318 940 352z" fill="#000" opacity=".22" />
          <path className="hs-fall" d="M1004 228h8v70h-8z" fill="url(#hs-fall)" />
          <path d="M968 150h10v-34h-10z" fill="#6a4226" />
          <path d="M973 78 1003 92 973 106 943 92z" fill="#4fb73c" /><path d="M943 92 973 106v26l-30-14z" fill="#3a952f" /><path d="M1003 92 973 106v26l30-14z" fill="#2c7a26" />
          <path className="hs-beam" d="M893 0h18v160h-18z" fill="url(#hs-beam)" />
          <path d="M888 150 902 144 916 150 902 156z" fill="#fff3c4" /><path d="M888 150 902 156v14l-14-6z" fill="#ffd25a" /><path d="M916 150 902 156v14l14-6z" fill="#d9a92c" />
          <path d="M1018 182v-26" stroke="#6a4226" strokeWidth="4" /><path d="M1004 150h28v12h-28z" fill="#c99a5b" />
        </g>
      </g>
    </svg>
  );
}
