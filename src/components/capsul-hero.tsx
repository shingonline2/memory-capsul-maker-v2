/**
 * Layered SVG/CSS hero for the landing page. Pure vector — no PNG, no canvas.
 * A capsule split into two halves drifts gently; a paper plane traces a soft
 * arc; ambient particles fade up. Respects prefers-reduced-motion.
 */
export function CapsulHero({ className = "" }: { className?: string }) {
  return (
    <div className={`relative aspect-[4/3] w-full ${className}`}>
      <svg
        viewBox="0 0 400 300"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="A pill-shaped memory capsule with a paper plane drifting around it."
        className="h-full w-full"
      >
        <defs>
          <linearGradient id="capL" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(266 85% 70%)" />
            <stop offset="100%" stopColor="hsl(330 80% 65%)" />
          </linearGradient>
          <linearGradient id="capR" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(40 95% 70%)" />
            <stop offset="100%" stopColor="hsl(20 95% 65%)" />
          </linearGradient>
          <radialGradient id="glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="hsl(266 85% 70%)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="hsl(266 85% 70%)" stopOpacity="0" />
          </radialGradient>
          <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>

        {/* Ambient glow */}
        <circle cx="200" cy="160" r="140" fill="url(#glow)" />

        {/* Faint dotted arc — the plane's path */}
        <path
          d="M 50 240 Q 200 60 360 200"
          fill="none"
          stroke="hsl(266 30% 60%)"
          strokeWidth="1.5"
          strokeDasharray="2 6"
          strokeLinecap="round"
          opacity="0.5"
        />

        {/* Capsule — two halves, slight tilt, gentle drift */}
        <g className="capsul-drift" style={{ transformOrigin: "200px 170px" }}>
          {/* Shadow */}
          <ellipse
            cx="200"
            cy="245"
            rx="90"
            ry="8"
            fill="hsl(266 30% 30%)"
            opacity="0.15"
            filter="url(#soft)"
          />
          <g transform="rotate(-18 200 170)">
            {/* Left half (purple) */}
            <path
              d="M 110 170 a 60 60 0 0 1 60 -60 h 30 v 120 h -30 a 60 60 0 0 1 -60 -60 z"
              fill="url(#capL)"
            />
            {/* Right half (sunset) */}
            <path d="M 200 110 h 30 a 60 60 0 0 1 0 120 h -30 z" fill="url(#capR)" />
            {/* Seam */}
            <line
              x1="200"
              y1="110"
              x2="200"
              y2="230"
              stroke="hsl(0 0% 100%)"
              strokeWidth="2"
              opacity="0.7"
            />
            {/* Specular highlight */}
            <path
              d="M 130 145 q 10 -15 30 -18"
              stroke="hsl(0 0% 100%)"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
              opacity="0.55"
            />
          </g>
        </g>

        {/* Paper plane — drifts along the arc */}
        <g className="capsul-plane" style={{ transformOrigin: "200px 150px" }}>
          <g transform="translate(60 220)">
            <g transform="rotate(-25)">
              <path
                d="M 0 0 L 36 -6 L 18 8 Z"
                fill="hsl(0 0% 100%)"
                stroke="hsl(266 50% 40%)"
                strokeWidth="1"
                strokeLinejoin="round"
              />
              <path
                d="M 18 8 L 36 -6 L 22 14 Z"
                fill="hsl(266 30% 88%)"
                stroke="hsl(266 50% 40%)"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </g>
          </g>
        </g>

        {/* Ambient particles */}
        <g className="capsul-spark">
          <circle cx="90" cy="80" r="2.5" fill="hsl(40 95% 65%)" />
          <circle cx="340" cy="90" r="2" fill="hsl(266 85% 70%)" />
          <circle cx="310" cy="250" r="1.8" fill="hsl(330 80% 65%)" />
          <circle cx="70" cy="180" r="1.5" fill="hsl(266 85% 70%)" />
        </g>
      </svg>

      <style>{`
        @keyframes capsul-drift {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50% { transform: translateY(-8px) rotate(2deg); }
        }
        @keyframes capsul-plane {
          0% { transform: translate(0,0) rotate(0deg); opacity: 0; }
          15% { opacity: 1; }
          50% { transform: translate(160px,-120px) rotate(20deg); opacity: 1; }
          85% { opacity: 1; }
          100% { transform: translate(320px,-30px) rotate(40deg); opacity: 0; }
        }
        @keyframes capsul-spark {
          0%, 100% { opacity: 0.2; }
          50% { opacity: 0.9; }
        }
        .capsul-drift { animation: capsul-drift 6s ease-in-out infinite; }
        .capsul-plane { animation: capsul-plane 7s ease-in-out infinite; }
        .capsul-spark { animation: capsul-spark 4s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .capsul-drift, .capsul-plane, .capsul-spark { animation: none; }
        }
      `}</style>
    </div>
  );
}
