export default function Chain() {
  return (
    <svg aria-hidden="true" viewBox="0 0 495 210" className="ice-chain">
      <defs>
        <linearGradient id="metal" x1="0" y1="0" x2=".18" y2="1">
          <stop stopColor="#7892c8" />
          <stop offset=".14" stopColor="white" />
          <stop offset=".34" stopColor="#667399" />
          <stop offset=".48" stopColor="#222c51" />
          <stop offset=".72" stopColor="#c6d7ff" />
          <stop offset=".82" stopColor="white" />
          <stop offset="1" stopColor="#657daa" />
        </linearGradient>
        <radialGradient id="flash">
          <stop stopColor="white" />
          <stop offset=".15" stopColor="#b5eeff" />
          <stop offset="1" stopColor="#5588ff" stopOpacity="0" />
        </radialGradient>
        <g id="gem">
          <path d="M0 -5 4 -3 5 1 2 5 -3 4 -5 0 -4 -3Z" fill="#e4efff" />
          <path
            d="M0 -5 1 1 -4 -3 M5 1 1 1 4 -3 M-3 4 1 1 2 5"
            fill="#758bc1"
          />
          <path d="M1 1 4 -3 0 -5 M-3 4 1 1 -5 0" fill="white" />
        </g>
        <g id="ice-link">
          <rect
            x="-35"
            y="-21"
            width="70"
            height="42"
            rx="19"
            stroke="#0b132c"
            strokeWidth="20"
            fill="none"
          />
          <rect
            x="-35"
            y="-21"
            width="70"
            height="42"
            rx="19"
            stroke="url(#metal)"
            strokeWidth="17"
            fill="none"
          />
          {Array.from({ length: 16 }, (_, j) => {
            const a = (j * Math.PI) / 8;
            return (
              <use
                href="#gem"
                key={j}
                transform={
                  "translate(" +
                  36 * Math.cos(a) +
                  " " +
                  22 * Math.sin(a) +
                  ") rotate(" +
                  j * 39 +
                  ")"
                }
              />
            );
          })}
        </g>
        <g id="shine">
          <circle r="38" fill="url(#flash)" />
          <path fill="white" d="M-25 0 -2 -2 0 -29 2 -2 25 0 2 2 0 29 -2 2Z" />
        </g>
      </defs>
      <g transform="rotate(-28 260 110)">
        {Array.from({ length: 19 }, (_, i) => (
          <use
            key={i}
            href="#ice-link"
            transform={"translate(" + (i * 34 - 64) + " 98) rotate(-36)"}
          />
        ))}
        <path d="M-40 169H610" stroke="url(#metal)" strokeWidth="15" />
        {Array.from({ length: 53 }, (_, i) => (
          <use
            href="#gem"
            key={i}
            transform={
              "translate(" + (i * 11 - 40) + " 169) rotate(" + i * 56 + ")"
            }
          />
        ))}
      </g>
      <use href="#shine" x="184" y="114" />
      <use href="#shine" x="336" y="76" />
      <use href="#shine" transform="translate(245 185) scale(.52)" />
    </svg>
  );
}
