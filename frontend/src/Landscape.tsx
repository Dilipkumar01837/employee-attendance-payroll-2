// Layered vector scenery scales with the sign-in page and compact time card.
function ridgeline(cx: number, cy: number, span: number, height: number, count: number, color: string) {
  const trees = []
  const points = []
  for (let i = 0; i < count; i++) {
    const f = i / count
    const x = cx + f * span
    const y = cy - height * (f * f * 0.6 + 0.4 * f) + Math.sin(f * 11) * 7
    points.push(x + ',' + y)
    const size = (0.32 + ((i * 67) % 41) / 52) * (0.5 + f)
    trees.push(<use key={i} href="#fir" transform={`translate(${x} ${y}) scale(${size})`} />)
  }
  return (
    <g fill={color}>
      <polygon points={[...points, cx + span + ',530', cx + ',530'].join(' ')} />
      {trees}
    </g>
  )
}
export function Landscape({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      className="landscape"
      viewBox="0 0 1000 520"
      aria-hidden="true"
      preserveAspectRatio={compact ? 'xMaxYMid slice' : 'xMidYMid slice'}
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#bfe1db" />
          <stop offset=".48" stopColor="#fcf2d6" />
          <stop offset=".8" stopColor="#f9c494" />
        </linearGradient>
        <linearGradient id="water" x2="0" y2="1">
          <stop stopColor="#f7e8bd" />
          <stop offset="1" stopColor="#81c1b6" />
        </linearGradient>
        <linearGradient id="glow">
          <stop stopColor="#ffdf91" />
          <stop offset="1" stopColor="#ffad64" />
        </linearGradient>
        <linearGradient id="mist">
          <stop stopColor="#ecf7ef" />
          <stop offset=".35" stopColor="#ecf7ef" />
          <stop offset=".68" stopColor="#e7f5ee" stopOpacity="0" />
        </linearGradient>
        <path
          id="fir"
          d="M-1 4v-12l-13 3 8-12-6 2 8-13-5 2 6-10-4 1 7-20 7 20-4-1 6 10-5-2 8 13-6-2 8 12-13-3V4Z"
        />
        <path id="bird" d="M-11-3q7 0 11 4Q4-5 10-6 4-3 0 4-3 0-11-3" fill="#314f4e" />
      </defs>
      <path fill="url(#sky)" d="M0 0h1000v520H0z" />
      <circle cx="792" cy="200" r="94" fill="#fff4cb" opacity=".42" />
      <circle cx="792" cy="200" r="68" fill="url(#glow)" />
      <g fill="#fffcf0" opacity=".82">
        <path d="M544 179q19-10 51-10 31-40 67-12 35-14 63 11l141 11Z" />
        <path d="M40 200q32-12 67-11 23-22 43-15 39-48 86 1 26-6 52 13l89 12Z" />
        <path d="M789 235l92-7q25-28 54-17 39-44 78-14v38Z" />
      </g>
      <use href="#bird" transform="translate(657 105) scale(.8)" />
      <use href="#bird" transform="translate(687 119) scale(.6)" />
      <use href="#bird" transform="translate(699 88)" />
      <path
        fill="#adccc0"
        d="M0 189l91 61 54-14 67 30 84-14 107 44 149-76 46 26 47-19 78 45 56-19 32 5 116-62 73 44v280H0Z"
      />
      <path
        fill="#7fb6aa"
        d="M0 278l109-31 67 33 86 24 168-26 47 7 76-30 64 30 29-5 63 21 76-26 44 6 93-41 78-5v285H0Z"
      />
      <path
        fill="#52978e"
        d="M0 221q80 10 170 66l94 24 65-11 146 29 101-24 123 29 67-34 46 6 65-29 123-35v278H0Z"
      />
      <path fill="url(#water)" d="M0 339h1000v181H0z" />
      <g fill="#fff4cf" opacity=".88">
        {Array.from({ length: 22 }, (_, i) => (
          <rect
            key={i}
            y={342 + i * 4}
            x={722 + Math.cos(i * 9) * 38}
            width={88 + Math.sin(i) * 64}
            height={1.6}
          />
        ))}
      </g>
      <path fill="#367d76" d="M0 248L325 350l-80 11H0Zm1000 17Q872 327 771 344l229 12Z" />
      {ridgeline(779, 354, 246, 80, 62, '#367d76')}
      <path fill="#21695f" d="M0 279q140 23 286 108l120 30-406-4Zm1000 12Q878 356 726 389l274 7Z" />
      {ridgeline(725, 396, 290, 89, 63, '#21695f')}
      <path fill="#134f49" d="M0 332q206 85 388 90t360 17q132-24 252-97v178H0Z" />
      {ridgeline(520, 463, 530, 126, 85, '#134f49')}
      <g transform="translate(1000 0) scale(-1 1)">{ridgeline(578, 438, 440, 104, 88, '#134f49')}</g>
      <path fill="#0d3838" d="M0 384q127 36 269 96l243 40H0Zm1000-10Q857 489 531 520h469Z" />
      {ridgeline(604, 535, 470, 159, 54, '#0d3838')}
      <g fill="#0d3838">
        <use href="#fir" transform="translate(925 465) scale(3.5)" />
        <use href="#fir" transform="translate(977 435) scale(4.5)" />
        <use href="#fir" transform="translate(842 517) scale(2.7)" />
        <use href="#fir" transform="translate(65 452) scale(4.6)" />
        <use href="#fir" transform="translate(137 471) scale(2.8)" />
      </g>
      {compact && <path fill="url(#mist)" d="M0 0h1000v520H0Z" />}
    </svg>
  )
}
