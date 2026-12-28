import React from "react";
export const looks = [
  "Робот",
  "Смокинг",
  "Заяц",
  "Ёлка",
  "Принцесса",
  "Космонавт",
];
const centers = [
  [256, 213, 94],
  [255, 211, 93],
  [256, 226, 98],
  [256, 199, 92],
  [256, 188, 94],
  [253, 163, 99],
];
export function Doll({ p, asset = null }) {
  const i = p.look,
    [x, y, r] = centers[i];
  return (
    <svg
      viewBox="58 0 396 512"
      className="doll"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={looks[i]}
      role="img"
    >
      <circle cx={x} cy={y} r={r} fill="#dfff00" />
      {p.photo ? (
        <image
          href={p.photo}
          x={x - r}
          y={y - r}
          width={2 * r}
          height={2 * r}
          style={{ clipPath: "circle(50% at 50% 50%)" }}
        />
      ) : (
        <path
          transform={"translate(" + x + " " + y + ")"}
          stroke="#08102b"
          strokeWidth="12"
          strokeLinecap="round"
          fill="none"
          d="M-29 -22v14 M29 -22v14 M-36 18Q0 57 36 18"
        />
      )}
      <image href={asset || "/look" + i + ".webp"} width="512" height="512" />
    </svg>
  );
}
