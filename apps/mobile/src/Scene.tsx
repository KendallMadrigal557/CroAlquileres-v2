import React from "react";
import Svg, {
  Path,
  Rect,
  Circle,
  G,
  Defs,
  LinearGradient,
  Stop,
} from "react-native-svg";
const palettes = [
  [
    "#70c7da",
    "#ffedbd",
    "#116b70",
    "#2ba6ab",
    "#f6ce92",
    "#fff1d3",
    "#b15b35",
    "#104a45",
  ],
  [
    "#809ec4",
    "#ffd5a6",
    "#486772",
    "#608877",
    "#879e72",
    "#cc8656",
    "#443f44",
    "#213f3e",
  ],
  [
    "#ed9980",
    "#ffdfac",
    "#785f71",
    "#4e9398",
    "#efc687",
    "#fff3dc",
    "#975151",
    "#243f47",
  ],
];
export function Scene({
  scene,
  variant = 0,
}: {
  scene: number;
  variant?: number;
}) {
  const [sky, haze, hill, water, sand, wall, roof, tree] = palettes[scene];
  const id = "sky" + scene + variant;
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 600 360"
      preserveAspectRatio="xMidYMid slice"
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={sky} />
          <Stop offset="1" stopColor={haze} />
        </LinearGradient>
      </Defs>
      <Rect width="600" height="280" fill={"url(#" + id + ")"} />
      <G transform={variant % 2 ? "translate(600 0) scale(-1 1)" : undefined}>
        <Circle cx={425 - variant * 12} cy="92" r="44" fill="#fff3cd" />
        <Path
          fill="#fff9ea"
          opacity=".66"
          d="M10 72h192Q186 59 163 63Q130 28 99 62Q72 51 50 67ZM445 132h166Q556 126 537 115Q502 103 488 126Z"
        />
        <Path
          fill={hill}
          opacity=".52"
          d="M0 100L90 150 156 120 264 190 338 135 414 186 560 101 600 123V235H0Z"
        />
        <Path
          fill={hill}
          d="M0 135L124 191 207 161 345 226 413 200 558 168 600 123V245H0Z"
        />
        <Rect y="224" width="600" height="140" fill={water} />
        <Path fill={sand} d="M0 270Q195 243 365 285T600 283V360H0Z" />
        <Path
          d="M380 238h94m-24 12h114m-206 11h70m90 11h76"
          stroke="#fff5da"
          strokeWidth="3"
          opacity=".6"
        />
        <G transform={"translate(" + (variant * 13 - 18) + " 0)"}>
          <Path
            fill={tree}
            opacity=".28"
            d="M105 299L255 350 507 309 381 265Z"
          />
          <Rect x="122" y="173" width="270" height="117" fill={wall} />
          <Path
            fill={roof}
            d={
              scene === 1
                ? "M86 200L202 48 319 200Z"
                : "M99 182L176 108H339L410 182Z"
            }
          />
          <Path
            fill={wall}
            d={
              scene === 1
                ? "M119 198L202 85 285 198Z"
                : "M121 182L176 121 241 182Z"
            }
          />
          <Path fill="#774125" opacity=".22" d="M239 182H392V290H239Z" />
          {[145, 193, 265, 320].map((x) => (
            <G key={x}>
              <Rect x={x} y="200" width="38" height="82" fill={tree} />
              <Path
                d={"M" + x + " 201l38 0v10l-38 48Z"}
                fill={sky}
                opacity=".55"
              />
              <Rect x={x + 18} y="200" width="2" height="82" fill={wall} />
            </G>
          ))}
          <Path d="M108 285h295v12H108ZM180 298h86v7h-86Z" fill={roof} />
        </G>
        {[45, 520, 573].map((x, i) => (
          <G
            key={x}
            transform={
              "translate(" +
              x +
              " " +
              (i === 1 ? 91 : 38) +
              ") scale(" +
              (i === 1 ? 0.78 : 1) +
              ")"
            }
            fill={tree}
          >
            {scene === 1 ? (
              <Path d="M-8 280V210H-69L-34 145H-56L-23 90H-42L0 5 42 90H23L56 145H34L69 210H8V280Z" />
            ) : (
              <>
                <Path d="M-10 285Q28 175 0 57Q46 164 11 285Z" />
                <Path d="M0 62Q-63 13 -101 81Q-43 50 0 68Q-60 69 -58 146Q-31 91 4 67Q48 89 69 139Q73 79 18 64Q77 47 122 89Q90 16 11 59Q64 6 93 11Q44 -6 5 51Q-11 -18 -73 3Q-22 18 0 62Z" />
              </>
            )}
          </G>
        ))}
        <Path
          fill={tree}
          d="M0 289Q36 270 74 317Q108 286 145 330Q235 354 319 360H0ZM600 264Q558 267 539 318Q496 281 456 339L341 360H600Z"
        />
      </G>
    </Svg>
  );
}
