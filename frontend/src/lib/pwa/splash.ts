import type { AppKey } from "./apps";

/** iPhone sizes: [device width px, device height px, CSS width, CSS height, pixel ratio]. */
const IPHONES: [number, number, number, number, number][] = [
  [1320, 2868, 440, 956, 3],
  [1206, 2622, 402, 874, 3],
  [1290, 2796, 430, 932, 3],
  [1179, 2556, 393, 852, 3],
  [1284, 2778, 428, 926, 3],
  [1170, 2532, 390, 844, 3],
  [1125, 2436, 375, 812, 3],
  [1242, 2688, 414, 896, 3],
  [828, 1792, 414, 896, 2],
  [750, 1334, 375, 667, 2],
  [640, 1136, 320, 568, 2],
];

/** The opening (splash) screens iPhones show while an installed app starts. No server code. */
export function startupImages(app: AppKey) {
  return IPHONES.map(([w, h, cw, ch, r]) => ({
    url: `/app-splash/${app}-${w}x${h}.jpg`,
    media: `(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
  }));
}
