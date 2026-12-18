import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { sticker } from "@/lib/theme";

export type CalMood = "happy" | "wink" | "excited" | "sleepy";

const WHITE = sticker.white;
const BLUSH = "#ffc234";
const eye = { fill: "none", stroke: WHITE, strokeWidth: 3.2, strokeLinecap: "round" as const };

function Face({ mood }: { mood: CalMood }) {
  if (mood === "wink") {
    return (
      <>
        <Path d="M35.5 51.5Q40 46.5 44.5 51.5" {...eye} />
        <Circle cx={60} cy={51} r={5} fill={WHITE} />
        <Circle cx={61} cy={50} r={2.3} fill={sticker.ink} />
        <Path d="M41 62Q50 72 59 62" fill="none" stroke={WHITE} strokeWidth={3.6} strokeLinecap="round" />
      </>
    );
  }
  if (mood === "excited") {
    return (
      <>
        <Path d="M35.5 52Q40 46 44.5 52" {...eye} />
        <Path d="M55.5 52Q60 46 64.5 52" {...eye} />
        <Path d="M41 61Q50 75 59 61Z" fill={WHITE} />
        <Path d="M14 24l1.4 3.8 3.8 1.4-3.8 1.4-1.4 3.8-1.4-3.8-3.8-1.4 3.8-1.4z" fill={BLUSH} />
        <Path d="M87 18l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z" fill={BLUSH} />
      </>
    );
  }
  if (mood === "sleepy") {
    return (
      <>
        <Path d="M35.5 50Q40 54.5 44.5 50" {...eye} />
        <Path d="M55.5 50Q60 54.5 64.5 50" {...eye} />
        <Circle cx={50} cy={64} r={2.6} fill={WHITE} />
        <Path
          d="M78 14h6l-6 7h6"
          fill="none"
          stroke={sticker.purple}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    );
  }
  return (
    <>
      <Circle cx={40} cy={51} r={5} fill={WHITE} />
      <Circle cx={60} cy={51} r={5} fill={WHITE} />
      <Circle cx={41} cy={50} r={2.3} fill={sticker.ink} />
      <Circle cx={61} cy={50} r={2.3} fill={sticker.ink} />
      <Path d="M42 63Q50 71 58 63" fill="none" stroke={WHITE} strokeWidth={3.6} strokeLinecap="round" />
    </>
  );
}

/** Cal, Cali's calendar mascot: the same drawing as the web app. One per screen. */
export function CalMascot({ mood = "happy", size = 120 }: { mood?: CalMood; size?: number }) {
  const blush = mood === "sleepy" ? 0.6 : 0.9;
  return (
    <Svg viewBox="0 0 100 100" width={size} height={size} accessibilityRole="image" accessibilityLabel={`Cal, ${mood}`}>
      <Defs>
        <LinearGradient id="cal-body" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#7c5bff" />
          <Stop offset="1" stopColor={sticker.purple} />
        </LinearGradient>
      </Defs>
      <Ellipse cx={50} cy={85} rx={23} ry={3.5} fill="#3b2488" opacity={0.15} />
      <Rect x={22} y={27} width={56} height={52} rx={15} fill="url(#cal-body)" />
      <Rect x={27} y={30} width={46} height={6} rx={3} fill={WHITE} opacity={0.18} />
      <Rect x={33} y={19} width={7} height={15} rx={3.5} fill={sticker.mintStrong} />
      <Rect x={60} y={19} width={7} height={15} rx={3.5} fill={sticker.mintStrong} />
      <Circle cx={33} cy={61} r={3.2} fill={BLUSH} opacity={blush} />
      <Circle cx={67} cy={61} r={3.2} fill={BLUSH} opacity={blush} />
      <Face mood={mood} />
    </Svg>
  );
}
