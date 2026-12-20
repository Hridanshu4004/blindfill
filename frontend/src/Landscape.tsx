// Deterministic ridgelines and tree silhouettes keep the illustration local.
function Ridge({
  height,
  slope,
  color,
  scale,
}: {
  height: number;
  slope: number;
  color: string;
  scale: number;
}) {
  const points = Array.from({ length: 141 }, (_, i) => {
    const x = i * 3;
    const y =
      height +
      slope * (x - 200) +
      12 * Math.sin(i / 15 + height) +
      5 * Math.cos(i / 6) +
      2 * Math.sin(i);
    return { x, y, h: scale * (5 + (17 * (1 + Math.sin(71 * i))) / 2) };
  });
  return (
    <g fill={color}>
      <polygon
        points={
          "0,600 " +
          points.map(({ x, y }) => x + "," + y).join(" ") +
          " 420,600"
        }
      />
      {points.map(({ x, y, h }, i) => (
        <use
          key={i}
          href="#pine"
          transform={
            "translate(" + x + " " + (y + 4) + ") scale(" + h / 20 + ")"
          }
        />
      ))}
    </g>
  );
}
export function Landscape() {
  return (
    <div className="art" aria-hidden="true">
      <svg viewBox="0 0 420 510" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stopColor="#a4dac6" />
            <stop offset=".49" stopColor="#fff6d8" />
            <stop offset="1" stopColor="#7fc7ae" />
          </linearGradient>
          <linearGradient id="shade" x2="0" y2="1">
            <stop stopColor="#013d35" stopOpacity="0" />
            <stop offset="1" stopColor="#042e29" />
          </linearGradient>
          <filter id="grain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency=".63"
              numOctaves="3"
              stitchTiles="stitch"
            />
          </filter>
          <path
            id="pine"
            d="M0-20 -3-11 -1-12 -4-6 -2-7 -5 0 5 0 2-7 4-6 1-12 3-11Z"
          />
        </defs>
        <path fill="url(#sky)" d="M0 0H420V510H0Z" />
        <circle cx="296" cy="192" r="57" fill="#fffde9" />
        <g fill="#fff" opacity=".44">
          <path d="M-5 116q30 1 54-10t69 6l46 5H-5M263 157q36-4 65-12t50-5q21-12 56-10v27Z" />
        </g>
        <path
          fill="#b2d6be"
          d="M0 221 72 181 103 199 144 177 222 230 255 219 327 245 420 186V510H0"
        />
        <path
          fill="#87bda8"
          d="M0 247 54 233 90 246 129 228 193 254 241 241 286 220 317 224 360 199 383 206 420 175V510H0"
        />
        <Ridge height={276} slope={0.28} color="#559e8b" scale={0.53} />
        <Ridge height={303} slope={-0.32} color="#287b69" scale={0.78} />
        <Ridge height={344} slope={0.33} color="#116151" scale={1.45} />
        <Ridge height={378} slope={-0.42} color="#064c43" scale={2.3} />
        <path fill="url(#shade)" d="M0 300H420V510H0Z" />
        <path
          fill="#fff"
          filter="url(#grain)"
          opacity=".16"
          d="M0 0H420V510H0Z"
        />
        <path
          d="M-10 256C114 242 166 134 110 150S118 269 215 134"
          stroke="#146354"
          strokeWidth="1.8"
          strokeDasharray="5 6"
          fill="none"
          strokeLinecap="round"
        />
        <g className="plane" transform="translate(143 72) rotate(-9 75 40)">
          <path d="M4 26 158 1 64 54Z" fill="#fff" />
          <path d="M64 54 158 1 74 85Z" fill="#77b19e" />
          <path d="M74 85 83 59 158 1Z" fill="#286e60" />
          <path d="M83 59 158 1 120 93Z" fill="#fafff9" />
        </g>
      </svg>
      <div>
        Fill once.
        <br />
        Fly through forms.
      </div>
    </div>
  );
}
