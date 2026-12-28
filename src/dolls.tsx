import React from "react";
export const looks = [
  "Робот",
  "Смокинг",
  "Заяц",
  "Ёлка",
  "Принцесса",
  "Супергерой",
];
export function Doll({ p }) {
  const i = p.look,
    c = ["#abc9ef", "#29355a", "#f7faff", "#20bb76", "#f479bd", "#387afd"][i];
  return (
    <svg
      className="doll"
      viewBox="0 0 160 205"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={looks[i]}
      role="img"
    >
      <g
        stroke="#101431"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill={c}
      >
        {i === 5 && <path fill="#fa324b" d="M56 116L18 186H142L104 116Z" />}
        {[1, -1].map((d) => (
          <g key={d} transform={"translate(80 0) scale(" + d + " 1)"}>
            <path d="M5 156V192H42Q43 177 23 177L26 156Z" />
            <path d="M6 191H43" stroke="white" />
            <path d="M22 117Q49 119 58 154L41 163L21 139" />
            <path fill="white" d="M44 159l5 8 4-5 5 3 3-12Z" />
            {i === 0 && (
              <path d="M35 128l-9 10m18-1-10 9m18-1-12 9" fill="none" />
            )}
            {i === 2 && (
              <>
                <ellipse cx="37" cy="181" rx="26" ry="13" />
                <ellipse cx="31" cy="40" rx="15" ry="38" />
                <ellipse fill="#ffb5ce" cx="31" cy="43" rx="7" ry="27" />
                <path d="M46 96l23-7m-23 13 22 5" />
              </>
            )}
            {i === 1 && <circle cx="53" cy="87" r="13" fill="#ffcbad" />}
            {i === 0 && <rect x="48" y="71" width="17" height="27" rx="6" />}
            {i === 4 && (
              <path fill="#ffb63e" d="M36 55Q50 112 74 105Q52 147 25 112Z" />
            )}
          </g>
        ))}
        <path d="M60 115Q38 139 55 171H105Q122 139 100 115Z" />
        {i === 0 && (
          <>
            <circle cx="80" cy="150" r="14" fill="#ffeb24" />
            <path d="M80 34l9-7-17-5 9-9" fill="none" stroke="#bceaff" />
            <circle cx="81" cy="10" r="7" />
          </>
        )}
        {i === 1 && (
          <>
            <path d="M59 120L80 164 101 120" fill="white" />
            <path fill="#9ea5ff" d="M60 122l40 20v-20l-40 20Z" />
          </>
        )}
        {i === 2 && (
          <>
            <path d="M71 140l15 41 6-41Z" fill="orange" />
            <path stroke="#52db39" d="M80 140l-8-12m9 12 6-13" />
            <circle cx="63" cy="149" r="12" />
            <circle cx="99" cy="149" r="12" />
          </>
        )}
        {i === 3 && (
          <>
            <path d="M54 111L30 144H44L20 176Q80 193 140 176L116 144H130L106 111Z" />
            <path
              stroke="gold"
              strokeWidth="6"
              fill="none"
              d="M41 145Q80 169 118 145"
            />
            <circle cx="62" cy="168" r="6" fill="red" />
            <circle cx="103" cy="166" r="6" fill="#f3f" />
          </>
        )}
        {i === 4 && <path d="M55 139L20 175Q80 203 140 175L105 139Z" />}
        {i === 5 && <path fill="gold" d="M60 139H100L80 164Z" />}
        <circle cx="80" cy="82" r="54" fill="white" />
        <circle cx="80" cy="82" r="50" fill="#c6ff07" />
        {p.photo ? (
          <image
            href={p.photo}
            x="31"
            y="33"
            width="98"
            height="98"
            style={{ clipPath: "circle(49% at 50% 50%)" }}
          />
        ) : (
          <path
            d="M64 70v9m32-9v9m-36 13q20 25 40 0"
            fill="none"
            strokeWidth="7"
          />
        )}
        {i === 1 && (
          <path
            d="M26 76Q10 19 70 26Q105 30 119 8Q147 46 99 52Q56 42 26 76"
            fill="#38416b"
          />
        )}
        {i === 3 && (
          <path
            fill="gold"
            d="M80 2L87 17 106 18 92 31 97 48 80 38 63 48 68 31 54 18 73 17Z"
          />
        )}
        {i === 4 && (
          <path fill="gold" d="M54 36L49 10 69 24 80 3 91 24 111 10 106 36Z" />
        )}
      </g>
    </svg>
  );
}
