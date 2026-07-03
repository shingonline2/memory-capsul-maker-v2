/**
 * Layered SVG/CSS celebration hero for the "Generate Chapter" page.
 * An open book floats above a soft platform; pages flip; sparkles rise.
 */
export function ChapterCelebrationHero({ className = "" }: { className?: string }) {
  return (
    <div className={`relative aspect-square w-full ${className}`}>
      <svg
        viewBox="0 0 200 200"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="An open book floating with pages turning and sparkles drifting up."
        className="h-full w-full"
      >
        <defs>
          <linearGradient id="bookCover" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(266 85% 60%)" />
            <stop offset="100%" stopColor="hsl(266 80% 40%)" />
          </linearGradient>
          <linearGradient id="bookPage" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="hsl(40 50% 98%)" />
            <stop offset="100%" stopColor="hsl(40 40% 92%)" />
          </linearGradient>
          <radialGradient id="bookGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="hsl(40 95% 65%)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="hsl(40 95% 65%)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ambient warm glow behind */}
        <circle cx="100" cy="100" r="80" fill="url(#bookGlow)" />

        {/* Floating shadow */}
        <ellipse
          className="chap-shadow"
          cx="100"
          cy="170"
          rx="55"
          ry="6"
          fill="hsl(266 50% 20%)"
          opacity="0.2"
        />

        {/* Book group, floats gently */}
        <g className="chap-float" style={{ transformOrigin: "100px 100px" }}>
          {/* Spine */}
          <rect x="98" y="50" width="4" height="90" fill="hsl(266 70% 30%)" />
          {/* Left cover */}
          <path d="M 30 60 L 100 50 L 100 140 L 30 150 Z" fill="url(#bookCover)" />
          {/* Right cover */}
          <path d="M 170 60 L 100 50 L 100 140 L 170 150 Z" fill="url(#bookCover)" />
          {/* Left static page */}
          <path d="M 40 65 L 98 56 L 98 134 L 40 142 Z" fill="url(#bookPage)" />
          {/* Right static page */}
          <path d="M 160 65 L 102 56 L 102 134 L 160 142 Z" fill="url(#bookPage)" />
          {/* Faux text lines */}
          {[0, 1, 2, 3].map((i) => (
            <rect
              key={`L${i}`}
              x="46"
              y={72 + i * 12}
              width="46"
              height="2"
              rx="1"
              fill="hsl(266 25% 55%)"
              opacity="0.7"
            />
          ))}
          {[0, 1, 2, 3].map((i) => (
            <rect
              key={`R${i}`}
              x="108"
              y={72 + i * 12}
              width="46"
              height="2"
              rx="1"
              fill="hsl(266 25% 55%)"
              opacity="0.7"
            />
          ))}

          {/* Turning page — rotates around the spine */}
          <g className="chap-page" style={{ transformOrigin: "100px 95px" }}>
            <path
              d="M 100 56 L 158 65 L 158 130 L 100 134 Z"
              fill="hsl(40 50% 99%)"
              stroke="hsl(266 20% 80%)"
              strokeWidth="0.5"
            />
          </g>
        </g>

        {/* Sparkles */}
        <g className="chap-spark">
          <Star x={50} y={40} size={3} color="hsl(40 95% 60%)" />
          <Star x={155} y={50} size={2.5} color="hsl(266 85% 65%)" />
          <Star x={170} y={120} size={2} color="hsl(330 80% 65%)" />
          <Star x={32} y={120} size={2.5} color="hsl(40 95% 60%)" />
        </g>
      </svg>

      <style>{`
        @keyframes chap-float {
          0%, 100% { transform: translateY(0) rotate(-2deg); }
          50% { transform: translateY(-6px) rotate(2deg); }
        }
        @keyframes chap-shadow {
          0%, 100% { transform: scaleX(1); opacity: 0.2; }
          50% { transform: scaleX(0.85); opacity: 0.12; }
        }
        @keyframes chap-page {
          0% { transform: rotateY(0deg); }
          50% { transform: rotateY(-160deg); }
          100% { transform: rotateY(0deg); }
        }
        @keyframes chap-spark {
          0%, 100% { opacity: 0.25; transform: translateY(0); }
          50% { opacity: 1; transform: translateY(-4px); }
        }
        .chap-float { animation: chap-float 5s ease-in-out infinite; }
        .chap-shadow { animation: chap-shadow 5s ease-in-out infinite; transform-origin: 100px 170px; }
        .chap-page { animation: chap-page 4.5s ease-in-out infinite; transform-box: fill-box; }
        .chap-spark { animation: chap-spark 3s ease-in-out infinite; transform-origin: center; }
        @media (prefers-reduced-motion: reduce) {
          .chap-float, .chap-shadow, .chap-page, .chap-spark { animation: none; }
        }
      `}</style>
    </div>
  );
}

function Star({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  const pts = [
    [0, -size],
    [size * 0.3, -size * 0.3],
    [size, 0],
    [size * 0.3, size * 0.3],
    [0, size],
    [-size * 0.3, size * 0.3],
    [-size, 0],
    [-size * 0.3, -size * 0.3],
  ]
    .map(([px, py]) => `${x + px},${y + py}`)
    .join(" ");
  return <polygon points={pts} fill={color} />;
}
