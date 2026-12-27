// Clean monochrome line glyphs shown to the left of each menu button (DOM and XR panels).
// Every icon is drawn with a single ink colour on a 1×1 grid (P(u, v) maps to pixels).

import * as THREE from 'three';
import { GRIDS } from './grids.js';
import { ui } from './theme.js';
import { cameraIcons } from '../eye/icons.js';

// Lineicons' gear-1 (regular), the gear the other apps (4d-viewer-threejs, …) use: six rounded
// teeth round a ring, on a 24 × 25 grid; filled, the holes cut out (evenodd)
const GEAR_PATHS = [
  'M11.9992 8.7743C9.88118 8.7743 8.16419 10.4913 8.16419 12.6093C8.16419 14.7273 9.88118 16.4443 11.9992 16.4443C14.1172 16.4443 15.8342 14.7273 15.8342 12.6093C15.8342 10.4913 14.1172 8.7743 11.9992 8.7743ZM9.66419 12.6093C9.66419 11.3197 10.7096 10.2743 11.9992 10.2743C13.2888 10.2743 14.3342 11.3197 14.3342 12.6093C14.3342 13.8989 13.2888 14.9443 11.9992 14.9443C10.7096 14.9443 9.66419 13.8989 9.66419 12.6093Z',
  'M2.5809 8.9224C1.96404 9.99083 2.33012 11.357 3.39854 11.9739C3.88777 12.2563 3.88776 12.9625 3.39856 13.2449C2.33013 13.8618 1.96407 15.2279 2.58092 16.2964L4.09692 18.9222C4.71391 19.9908 6.08044 20.3568 7.14896 19.7399C7.63844 19.4573 8.25011 19.8106 8.25011 20.3754C8.25011 21.6092 9.2503 22.6094 10.4841 22.6094H13.5165C14.7502 22.6094 15.7501 21.6091 15.7501 20.3756C15.7501 19.8108 16.3615 19.458 16.8503 19.7402C17.9185 20.357 19.2845 19.991 19.9012 18.9227L21.4176 16.2963C22.0344 15.2279 21.6684 13.8617 20.6 13.2449C20.1108 12.9624 20.1108 12.2563 20.6 11.9739C21.6684 11.3571 22.0345 9.99089 21.4176 8.92247L19.9012 6.29604C19.2845 5.2278 17.9185 4.86179 16.8503 5.47854C16.3615 5.76076 15.7501 5.40794 15.7501 4.84314C15.7501 3.60961 14.7502 2.60938 13.5165 2.60938H10.4841C9.2503 2.60938 8.25011 3.60957 8.25011 4.84337C8.25011 5.40822 7.63842 5.76152 7.14894 5.47892C6.08042 4.86201 4.71388 5.22797 4.09689 6.29663L2.5809 8.9224ZM4.14854 10.6748C3.79755 10.4722 3.6773 10.0234 3.87994 9.6724L5.39593 7.04663C5.59863 6.69554 6.04772 6.57518 6.39894 6.77796C7.88811 7.63773 9.75011 6.56327 9.75011 4.84337C9.75011 4.43799 10.0787 4.10937 10.4841 4.10937L13.5165 4.10937C13.9216 4.10937 14.2501 4.43788 14.2501 4.84314C14.2501 6.56227 16.1112 7.63733 17.6003 6.77758C17.9511 6.57504 18.3997 6.69524 18.6022 7.04604L20.1186 9.67247C20.3212 10.0234 20.201 10.4722 19.85 10.6749C18.3608 11.5346 18.3608 13.6841 19.85 14.5439C20.2009 14.7465 20.3212 15.1953 20.1186 15.5463L18.6022 18.1727C18.3996 18.5235 17.9511 18.6437 17.6003 18.4412C16.1112 17.5815 14.2501 18.6565 14.2501 20.3756C14.2501 20.7809 13.9216 21.1094 13.5165 21.1094H10.4841C10.0787 21.1094 9.75011 20.7808 9.75011 20.3754C9.75011 18.6555 7.88812 17.5811 6.39896 18.4408C6.04774 18.6436 5.59866 18.5232 5.39596 18.1722L3.87996 15.5464C3.67732 15.1954 3.79757 14.7466 4.14856 14.5439C5.63778 13.6841 5.63775 11.5346 4.14854 10.6748Z',
];
let gearPaths = null; // Path2D, made on first use

/** Options icon: a gear (the Options button, in XR too), `size` across, centred at (cx, cy). */
export function drawMenuIcon(ctx, cx, cy, size, color = ui.text) {
  gearPaths ??= GEAR_PATHS.map((d) => new Path2D(d));
  const k = size / 20; // the gear is 20 units across (2.3–21.7 wide, 2.6–22.6 tall)
  ctx.save();
  ctx.translate(cx - 12 * k, cy - 12.61 * k); // its centre (12, 12.61) to (cx, cy)
  ctx.scale(k, k);
  ctx.fillStyle = color;
  for (const path of gearPaths) ctx.fill(path, 'evenodd');
  ctx.restore();
}

// Lineicons' game-pad-modern-1 (regular), the XR Control Guides icon 4d-viewer-threejs uses: a
// d-pad and two buttons (filled), and the pad's outline (its inside cut out, evenodd), on a 24 grid
const GAMEPAD_PATHS = [
  'M9.30277 7.73899C9.71699 7.73899 10.0528 8.07477 10.0528 8.48899V9.49289H11.0577C11.4719 9.49289 11.8077 9.82868 11.8077 10.2429C11.8077 10.6571 11.4719 10.9929 11.0577 10.9929H10.0528V11.9998C10.0528 12.414 9.71699 12.7498 9.30277 12.7498C8.88856 12.7498 8.55277 12.414 8.55277 11.9998V10.9929H7.54691C7.1327 10.9929 6.79691 10.6571 6.79691 10.2429C6.79691 9.82868 7.1327 9.49289 7.54691 9.49289H8.55277V8.48899C8.55277 8.07477 8.88856 7.73899 9.30277 7.73899Z',
  'M14.4786 11.7458C14.4786 11.3316 14.8143 10.9958 15.2286 10.9958H16.1063C16.5205 10.9958 16.8563 11.3316 16.8563 11.7458C16.8563 12.16 16.5205 12.4958 16.1063 12.4958H15.2286C14.8143 12.4958 14.4786 12.16 14.4786 11.7458Z',
  'M15.2286 7.98899C14.8143 7.98899 14.4786 8.32477 14.4786 8.73899C14.4786 9.1532 14.8143 9.48899 15.2286 9.48899H16.1063C16.5205 9.48899 16.8563 9.1532 16.8563 8.73899C16.8563 8.32477 16.5205 7.98899 16.1063 7.98899H15.2286Z',
  'M6.40196 5.01796C10.0998 4.33386 13.8918 4.33386 17.5897 5.01796L19.1553 5.30761C20.1235 5.48672 20.8627 6.2745 20.98 7.25207L22.1472 16.9817C22.3078 18.321 21.2621 19.4997 19.9132 19.4997H17.8162C17.0356 19.4997 16.3108 19.0951 15.901 18.4307L14.4675 16.106C14.3309 15.8845 14.0893 15.7497 13.8291 15.7497H10.1625C9.90231 15.7497 9.66071 15.8845 9.52413 16.106L8.09059 18.4307C7.68086 19.0951 6.95605 19.4997 6.17545 19.4997H4.07843C2.72954 19.4997 1.68378 18.321 1.84445 16.9817L3.01164 7.25207C3.12892 6.2745 3.86817 5.48672 4.83632 5.30761L6.40196 5.01796ZM17.3168 6.49293C13.7993 5.8422 10.1923 5.8422 6.67483 6.49293L5.10919 6.78258C4.78647 6.84228 4.54006 7.10488 4.50096 7.43073L3.33377 17.1603C3.28022 17.6068 3.6288 17.9997 4.07843 17.9997H6.17545C6.43565 17.9997 6.67726 17.8648 6.81383 17.6433L8.24738 15.3187C8.6571 14.6542 9.38192 14.2497 10.1625 14.2497H13.8291C14.6097 14.2497 15.3345 14.6542 15.7442 15.3187L17.1778 17.6433C17.3144 17.8648 17.556 17.9997 17.8162 17.9997H19.9132C20.3628 17.9997 20.7114 17.6068 20.6578 17.1603L19.4907 7.43073C19.4516 7.10488 19.2051 6.84228 18.8824 6.78258L17.3168 6.49293Z',
];
let gamepadPaths = null; // Path2D, made on first use

/** The gamepad, `s` the icon box, centred at (cx, cy); as wide as the gear. */
function gamepad(ctx, s, cx, cy) {
  gamepadPaths ??= GAMEPAD_PATHS.map((d) => new Path2D(d));
  const k = (s * 0.76) / 20.3; // the pad is 20.3 units across (1.83–22.16), centred on (12, 12)
  ctx.save();
  ctx.translate(cx - 12 * k, cy - 12 * k);
  ctx.scale(k, k);
  for (const path of gamepadPaths) ctx.fill(path, 'evenodd');
  ctx.restore();
}

// Lineicons' gauge-1 (regular), the Performance panel's icon in every project, on a 24 grid
const GAUGE_PATHS = [
  'M20.5 14.3105C20.5 13.1943 20.2801 12.089 19.853 11.0577C19.8068 10.9462 19.7583 10.8358 19.7075 10.7266L18.6527 11.3356C18.294 11.5427 17.8353 11.4198 17.6282 11.061C17.4211 10.7023 17.544 10.2436 17.9027 10.0365L18.9575 9.42755C18.6757 9.02601 18.3589 8.64867 18.0104 8.30014C17.2211 7.51084 16.2841 6.88474 15.2528 6.45757C14.4532 6.12638 13.6092 5.91981 12.75 5.8437V7.06055C12.75 7.47476 12.4142 7.81055 12 7.81055C11.5858 7.81055 11.25 7.47476 11.25 7.06055V5.8437C10.3908 5.91981 9.54676 6.12638 8.74719 6.45757C7.71592 6.88474 6.77889 7.51084 5.98959 8.30014C5.64116 8.64857 5.32453 9.0258 5.04277 9.42721L6.09729 10.036C6.45601 10.2431 6.57891 10.7018 6.3718 11.0605C6.1647 11.4193 5.70601 11.5422 5.34729 11.3351L4.2927 10.7262C4.24184 10.8356 4.19327 10.9461 4.14702 11.0577C3.71986 12.089 3.5 13.1943 3.5 14.3105C3.5 15.4268 3.71986 16.5321 4.14702 17.5634C4.1932 17.6748 4.24169 17.7852 4.29247 17.8944L5.34533 17.2865C5.70405 17.0794 6.16274 17.2023 6.36985 17.561C6.57696 17.9198 6.45405 18.3784 6.09533 18.5856L4.36328 19.5856C4.00456 19.7927 3.54587 19.6698 3.33876 19.311C3.33162 19.2987 3.32488 19.2862 3.31852 19.2736C3.10938 18.9078 2.92314 18.5283 2.76121 18.1374C2.25866 16.9241 2 15.6238 2 14.3105C2 12.9973 2.25866 11.697 2.76121 10.4837C3.26375 9.27046 4.00035 8.16806 4.92893 7.23948C5.85752 6.31089 6.95991 5.5743 8.17317 5.07175C9.38642 4.5692 10.6868 4.31055 12 4.31055C13.3132 4.31055 14.6136 4.5692 15.8268 5.07175C17.0401 5.5743 18.1425 6.31089 19.0711 7.23948C19.9997 8.16807 20.7362 9.27046 21.2388 10.4837C21.7413 11.697 22 12.9973 22 14.3105C22 15.6238 21.7413 16.9241 21.2388 18.1374C21.071 18.5425 20.8771 18.9352 20.6587 19.3133C20.4515 19.6719 19.9927 19.7947 19.6341 19.5875C19.6165 19.5773 19.5995 19.5665 19.5831 19.5552L17.9027 18.5851C17.544 18.378 17.4211 17.9193 17.6282 17.5605C17.8353 17.2018 18.294 17.0789 18.6527 17.286L19.7073 17.8949C19.7582 17.7855 19.8067 17.675 19.853 17.5634C20.2801 16.5321 20.5 15.4268 20.5 14.3105Z',
  'M12.0003 10.186L12.6636 9.83595C12.5338 9.58997 12.2785 9.43604 12.0003 9.43604C11.7222 9.43604 11.4669 9.58997 11.337 9.83595L12.0003 10.186Z',
  'M12.0003 10.186C11.337 9.83595 11.3371 9.83589 11.337 9.83595L11.3356 9.83873L11.3319 9.84572L11.3182 9.87189L11.2673 9.96985C11.2237 10.0542 11.1617 10.175 11.0874 10.3226C10.9391 10.6172 10.7407 11.0205 10.5416 11.4527C10.3435 11.8828 10.1399 12.3519 9.98425 12.7757C9.84213 13.1627 9.69531 13.6255 9.69531 13.991C9.69531 15.2641 10.7273 16.296 12.0003 16.296C13.2733 16.296 14.3053 15.2641 14.3053 13.991C14.3053 13.6255 14.1585 13.1627 14.0164 12.7757C13.8608 12.3519 13.6571 11.8828 13.459 11.4527C13.2599 11.0205 13.0615 10.6172 12.9132 10.3226C12.8389 10.175 12.7769 10.0542 12.7334 9.96985L12.6825 9.87189L12.6687 9.84572L12.6651 9.83873L12.6636 9.83595C12.6636 9.83589 12.6636 9.83595 12.0003 10.186ZM11.904 12.0803C11.9362 12.0105 11.9684 11.9414 12.0003 11.8734C12.0323 11.9414 12.0645 12.0105 12.0966 12.0803C12.2872 12.4941 12.4724 12.9225 12.6083 13.2927C12.6764 13.478 12.7285 13.6391 12.7629 13.7705C12.7799 13.8358 12.7912 13.8885 12.7979 13.9293C12.8013 13.9494 12.8032 13.9648 12.8043 13.976C12.8053 13.9863 12.8053 13.9912 12.8053 13.9912C12.8053 14.4357 12.4449 14.796 12.0003 14.796C11.5558 14.796 11.1954 14.4357 11.1953 13.9912C11.1953 13.9912 11.1954 13.9863 11.1964 13.976C11.1974 13.9648 11.1994 13.9494 11.2027 13.9293C11.2095 13.8885 11.2207 13.8358 11.2378 13.7705C11.2721 13.6391 11.3243 13.478 11.3923 13.2927C11.5283 12.9225 11.7134 12.4941 11.904 12.0803Z',
];
let gaugePaths = null; // Path2D, made on first use

/** The gauge, `s` the icon box, centred at (cx, cy): as wide as the gear. */
function gauge(ctx, s, cx, cy) {
  gaugePaths ??= GAUGE_PATHS.map((d) => new Path2D(d));
  const k = s / 24 / 0.86;
  ctx.save();
  ctx.translate(cx - 12 * k, cy - 12 * k);
  ctx.scale(k, k);
  for (const path of gaugePaths) ctx.fill(path, 'evenodd');
  ctx.restore();
}

// Gyro Turning: a gamepad's outline with a turning arrow over it, archery-threejs's (Icon.jsx), on a 24 grid
const GYRO_PATH = 'M7.2 11.2h9.6l3.84 1.44 1.92 5.2-2.4 2.4-4.32-2.6H8.16l-4.32 2.6-2.4-2.4 1.92-5.2ZM6 6.5a8.5 5 0 0 1 12 0M18 6.5l.4-2.6M18 6.5l-2.6-.2';
let gyroPath = null; // Path2D, made on first use

/** The gyro glyph, `s` the icon box, centred at (cx, cy): the 24 grid's 1.68–22.32 filling the box (ICONS.md), stroked as the others. */
function gyro(ctx, s, cx, cy) {
  gyroPath ??= new Path2D(GYRO_PATH);
  const k = s / 20.64;
  ctx.save();
  ctx.translate(cx - 12 * k, cy - 12 * k);
  ctx.scale(k, k);
  ctx.lineWidth /= k;
  ctx.stroke(gyroPath);
  ctx.restore();
}

// Mouse / Keyboard as the input last touched: Lineicons' mouse-2 (regular), as in every project
const MOUSE_PATH = 'M4.50006 9.86722C4.50006 5.72506 7.85794 2.36719 12.0001 2.36719C16.1422 2.36719 19.5001 5.72507 19.5001 9.86722V14.8672C19.5001 19.0093 16.1422 22.3672 12.0001 22.3672C7.85794 22.3672 4.50006 19.0093 4.50006 14.8672V10.6269C4.50002 10.6236 4.5 10.6204 4.5 10.6172C4.5 10.614 4.50002 10.6107 4.50006 10.6075V9.86722ZM6.00006 11.3672V14.8672C6.00006 18.1809 8.68637 20.8672 12.0001 20.8672C15.3138 20.8672 18.0001 18.1809 18.0001 14.8672V11.3672H6.00006ZM11.2501 9.86719L11.2501 3.91361C8.29035 4.28268 6.00008 6.80747 6.00006 9.86719H11.2501ZM12.7501 9.86719H18.0001C18.0001 6.80747 15.7098 4.28268 12.7501 3.91361L12.7501 9.86719Z';
let mousePath = null; // Path2D, made on first use
function mouseGlyph(ctx, s, cx, cy) {
  mousePath ??= new Path2D(MOUSE_PATH);
  const k = s / 24 / 0.86; // (`s` is 0.86 of the icon's whole square)
  ctx.save();
  ctx.translate(cx - 12 * k, cy - 12 * k);
  ctx.scale(k, k);
  ctx.fill(mousePath, 'evenodd');
  ctx.restore();
}

// The other inputs last touched, in the Header Label: every project's (threejs-ui ICONS.md), on the 24 grid
const INPUT_PATHS = {
  touch: 'M9.5 14.75V8.5a1.5 1.5 0 0 1 3 0v4.75l4.4.9a2 2 0 0 1 1.6 2.3l-.5 2.9a3 3 0 0 1-3 2.4h-2.6a3 3 0 0 1-2.4-1.2l-3.3-4.3a1.4 1.4 0 0 1 2.1-1.85ZM6.75 9.9a4.5 4.5 0 1 1 8.5 0',
  xr: 'M10 7.25a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM6.25 7.25h.01M4.5 10.6l1.15 8.2a1.8 1.8 0 0 0 3.55-.5l-1-7.85M21.5 7.25a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM17.75 7.25h.01M19.5 10.6l-1.15 8.2a1.8 1.8 0 0 1-3.55-.5l1-7.85',
};
const inputPaths = {}; // Path2Ds, made on first use
function inputGlyph(ctx, s, cx, cy, input) {
  inputPaths[input] ??= new Path2D(INPUT_PATHS[input]);
  const k = s / 20.64; // (as gyro's)
  ctx.save();
  ctx.translate(cx - 12 * k, cy - 12 * k);
  ctx.scale(k, k);
  ctx.lineWidth /= k;
  ctx.stroke(inputPaths[input]);
  ctx.restore();
}

// Orbit: User / Object, every project's (orbitIcons.js): Lineicons' refresh-circle-1-clockwise round target-user's
// figure or a cube, on a 25 × 24 grid
const ORBIT_RING = [
  'M3.13644 9.54175C3.02923 9.94185 3.26667 10.3531 3.66676 10.4603C4.06687 10.5675 4.47812 10.3301 4.58533 9.92998C5.04109 8.22904 6.04538 6.72602 7.44243 5.65403C8.83948 4.58203 10.5512 4.00098 12.3122 4.00098C14.0731 4.00098 15.7848 4.58203 17.1819 5.65403C18.3999 6.58866 19.3194 7.85095 19.8371 9.28639L18.162 8.34314C17.801 8.1399 17.3437 8.26774 17.1405 8.62867C16.9372 8.98959 17.0651 9.44694 17.426 9.65017L20.5067 11.3849C20.68 11.4825 20.885 11.5072 21.0766 11.4537C21.2682 11.4001 21.4306 11.2727 21.5282 11.0993L23.2629 8.01828C23.4661 7.65734 23.3382 7.2 22.9773 6.99679C22.6163 6.79358 22.159 6.92145 21.9558 7.28239L21.195 8.63372C20.5715 6.98861 19.5007 5.54258 18.095 4.464C16.436 3.19099 14.4033 2.50098 12.3122 2.50098C10.221 2.50098 8.1883 3.19099 6.52928 4.464C4.87027 5.737 3.67766 7.52186 3.13644 9.54175Z',
  'M21.4906 14.4582C21.5978 14.0581 21.3604 13.6469 20.9603 13.5397C20.5602 13.4325 20.1489 13.6699 20.0417 14.07C19.5859 15.7709 18.5816 17.274 17.1846 18.346C15.7875 19.418 14.0758 19.999 12.3149 19.999C10.5539 19.999 8.84219 19.418 7.44514 18.346C6.2292 17.4129 5.31079 16.1534 4.79261 14.721L6.45529 15.6573C6.81622 15.8605 7.27356 15.7327 7.47679 15.3718C7.68003 15.0108 7.55219 14.5535 7.19127 14.3502L4.11056 12.6155C3.93723 12.5179 3.73222 12.4932 3.54065 12.5467C3.34907 12.6003 3.18662 12.7278 3.08903 12.9011L1.3544 15.9821C1.15119 16.3431 1.27906 16.8004 1.64 17.0036C2.00094 17.2068 2.45828 17.079 2.66149 16.718L3.42822 15.3562C4.05115 17.0054 5.12348 18.4552 6.532 19.536C8.19102 20.809 10.2237 21.499 12.3149 21.499C14.406 21.499 16.4387 20.809 18.0977 19.536C19.7568 18.263 20.9494 16.4781 21.4906 14.4582Z',
];
const ORBIT_FIGURE = [
  'M10.3838 9.86042C10.3838 8.96777 11.1074 8.24414 12.0001 8.24414C12.8927 8.24414 13.6163 8.96777 13.6163 9.86042C13.6163 10.7531 12.8927 11.4767 12.0001 11.4767C11.1074 11.4767 10.3838 10.7531 10.3838 9.86042Z',
  'M10.7862 12.0869C9.55 12.0869 8.54785 13.0891 8.54785 14.3253V15.2555C8.54785 15.6697 8.88364 16.0055 9.29785 16.0055H14.7029C15.1171 16.0055 15.4529 15.6697 15.4529 15.2555V14.3253C15.4529 13.0891 14.4508 12.0869 13.2145 12.0869H10.7862ZM10.0479 14.3253C10.0479 13.9175 10.3784 13.5869 10.7862 13.5869H13.2145C13.6223 13.5869 13.9529 13.9175 13.9529 14.3253V14.5055H10.0479V14.3253Z',
];
const ORBIT_CUBE = 'M12.31 6.87 17.17 9.43V14.56L12.31 17.13 7.45 14.57V9.44Z M7.45 9.43 12.31 12.00 17.17 9.43 M12.31 12.00V17.13';

/** Orbit's icon, `s` the icon box, centred at (cx, cy): the ring round you (`user`) or a cube. */
function orbit(ctx, s, cx, cy, user) {
  const k = s / 24 / 0.86; // (`s` is 0.86 of the icon's whole square)
  ctx.save();
  ctx.translate(cx - 12.31 * k, cy - 12 * k);
  ctx.scale(k, k);
  for (const d of ORBIT_RING) ctx.fill(new Path2D(d));
  if (user) {
    ctx.translate(12.31, 12);
    ctx.scale(1.45, 1.45);
    ctx.translate(-12, -12.12);
    for (const d of ORBIT_FIGURE) ctx.fill(new Path2D(d));
  } else {
    ctx.lineWidth = 1.5;
    ctx.stroke(new Path2D(ORBIT_CUBE));
  }
  ctx.restore();
}

function line(ctx, P, pts) {
  ctx.beginPath();
  pts.forEach(([u, v], i) => (i ? ctx.lineTo(...P(u, v)) : ctx.moveTo(...P(u, v))));
  ctx.stroke();
}

function poly(ctx, P, pts, { fill = false } = {}) {
  ctx.beginPath();
  pts.forEach(([u, v], i) => (i ? ctx.lineTo(...P(u, v)) : ctx.moveTo(...P(u, v))));
  ctx.closePath();
  if (fill) ctx.fill();
  ctx.stroke();
}

function circle(ctx, P, u, v, r, s, { fill = false } = {}) {
  ctx.beginPath();
  ctx.arc(...P(u, v), r * s, 0, Math.PI * 2);
  if (fill) ctx.fill();
  else ctx.stroke();
}

function roundedRect(ctx, P, u, v, w, h, r, s) {
  const [x, y] = P(u, v);
  const W = w * s, H = h * s, R = r * s;
  ctx.beginPath();
  ctx.moveTo(x + R, y);
  ctx.arcTo(x + W, y, x + W, y + H, R);
  ctx.arcTo(x + W, y + H, x, y + H, R);
  ctx.arcTo(x, y + H, x, y, R);
  ctx.arcTo(x, y, x + W, y, R);
  ctx.closePath();
}

function plus(ctx, P, u, v, r) {
  line(ctx, P, [[u - r, v], [u + r, v]]);
  line(ctx, P, [[u, v - r], [u, v + r]]);
}

function floppy(ctx, P, s) {
  poly(ctx, P, [[0.18, 0.16], [0.7, 0.16], [0.84, 0.3], [0.84, 0.84], [0.18, 0.84]]);
  line(ctx, P, [[0.32, 0.16], [0.32, 0.36], [0.62, 0.36], [0.62, 0.16]]); // shutter
  roundedRect(ctx, P, 0.3, 0.56, 0.42, 0.28, 0.03, s); // label
  ctx.stroke();
}

function speaker(ctx, P) {
  poly(ctx, P, [[0.14, 0.4], [0.28, 0.4], [0.48, 0.22], [0.48, 0.78], [0.28, 0.6], [0.14, 0.6]]);
}

/** Small cloud outline in the upper half of the icon box. */
function cloud(ctx, P, s) {
  ctx.beginPath();
  const [x0, y0] = P(0.22, 0.56);
  ctx.moveTo(x0, y0);
  ctx.arc(...P(0.3, 0.46), 0.1 * s, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(...P(0.46, 0.36), 0.14 * s, Math.PI * 1.05, Math.PI * 1.95);
  ctx.arc(...P(0.66, 0.44), 0.12 * s, Math.PI * 1.4, Math.PI * 0.5);
  ctx.closePath();
  ctx.stroke();
}

/** Regular hexagon (pointy top) filling most of the icon box. */
const HEX = [0, 1, 2, 3, 4, 5].map((i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 3;
  return [0.5 + Math.cos(a) * 0.38, 0.5 + Math.sin(a) * 0.38];
});

/** A cut gem: a flat crown over a pointed base. */
const GEM = [[0.3, 0.2], [0.7, 0.2], [0.84, 0.38], [0.5, 0.84], [0.16, 0.38]];

/** Two beamed eighth notes. */
function musicNote(ctx, P, s) {
  ctx.fillStyle = ui.text;
  for (const [x, y] of [[0.34, 0.72], [0.66, 0.64]]) {
    const [cx, cy] = P(x, y);
    ctx.beginPath();
    ctx.ellipse(cx, cy, s * 0.09, s * 0.065, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  line(ctx, P, [[0.42, 0.7], [0.42, 0.26]]); // stems…
  line(ctx, P, [[0.74, 0.62], [0.74, 0.18]]);
  ctx.lineWidth *= 2;
  line(ctx, P, [[0.42, 0.27], [0.74, 0.19]]); // …and the beam
  ctx.lineWidth /= 2;
}

const SHAPE_VIEW = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.42, -0.62, 0, 'XYZ'));

/** The camera settings' glyph: a dot (what it orbits) with an arrow round it, clockwise (`dir` 1) or anticlockwise (-1). */
function orbitArrow(ctx, P, dir) {
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const a = (dir * (-150 + i * 22.5) * Math.PI) / 180; // a 270° arc
    pts.push([0.5 + 0.32 * Math.cos(a), 0.5 + 0.32 * Math.sin(a)]);
  }
  line(ctx, P, pts);
  const [u, v] = pts[pts.length - 1], [pu, pv] = pts[pts.length - 2];
  const tu = u - pu, tv = v - pv, len = Math.hypot(tu, tv);
  const du = (tu / len) * 0.14, dv = (tv / len) * 0.14; // the arrowhead, along the arc's end
  line(ctx, P, [[u - du - dv * 0.7, v - dv + du * 0.7], [u, v], [u - du + dv * 0.7, v - dv - du * 0.7]]);
  circle(ctx, P, 0.5, 0.5, 0.07, P(1, 0)[0] - P(0, 0)[0], { fill: true });
}

/** Grid mode `id`'s cell as a line drawing: the outlines of its front faces, seen from above right. */
function cellGlyph(ctx, P, id) {
  const { cmFaces: faces, cmVertices: vertices, iconUp, iconTwist = 0 } = GRIDS[id]; // (the shape as drawn: cm)
  const r = Math.max(...vertices.map((v) => v.length()));
  // a grid whose cells have an axis (iconUp: the hexagonal prisms' columns) is drawn with it
  // upright, turned iconTwist (radians) about it
  const view = iconUp
    ? SHAPE_VIEW.clone().multiply(new THREE.Matrix4().makeRotationY(iconTwist)).multiply(new THREE.Matrix4().makeRotationFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...iconUp).normalize(), new THREE.Vector3(0, 1, 0))))
    : SHAPE_VIEW;
  ctx.lineWidth *= 0.6; // many small faces: finer lines than the other glyphs
  for (const f of faces) {
    if (f.normal.clone().transformDirection(view).z <= 1e-4) continue; // back face
    poly(ctx, P, f.verts.map((v) => {
      const q = v.clone().applyMatrix4(view);
      return [0.5 + (q.x / r) * 0.4, 0.5 - (q.y / r) * 0.4];
    }));
  }
}

// Display → Theme's: Lineicons' (regular) colour-palette-3, sun-1, moon-half-right-5, leaf-1 and heart, every project's
const THEME_PATHS = {
  theme: { w: 25, h: 24, d: [
    'M15.0279 7.22682C15.516 6.73867 16.3075 6.73867 16.7956 7.22682C17.2838 7.71498 17.2839 8.50651 16.7957 8.99466C16.3075 9.48282 15.5161 9.48282 15.0279 8.99466C14.5398 8.50651 14.5397 7.71498 15.0279 7.22682Z',
    'M9.01828 15.0053C8.53013 14.5171 7.73867 14.5171 7.25052 15.0053C6.76236 15.4934 6.76236 16.2849 7.25052 16.773C7.73867 17.2612 8.5302 17.2613 9.01836 16.7731C9.50651 16.2849 9.50644 15.4934 9.01828 15.0053Z',
    'M7.0341 9.369C7.70093 9.54768 8.09666 10.2331 7.91798 10.8999C7.7393 11.5668 7.05386 11.9626 6.38702 11.7839C5.72019 11.6052 5.32446 10.9198 5.50314 10.253C5.68182 9.58615 6.36726 9.19032 7.0341 9.369Z',
    'M10.9228 7.89465C11.5896 7.71598 11.9853 7.03056 11.8067 6.36372C11.628 5.69689 10.9426 5.30116 10.2757 5.47984C9.60889 5.65852 9.21306 6.34396 9.39174 7.0108C9.57042 7.67763 10.2559 8.07333 10.9228 7.89465Z',
    'M2.02344 12C2.02344 6.47715 6.50059 2 12.0234 2C17.5463 2 22.0234 6.47715 22.0234 12C22.0234 12.7351 21.4156 13.2734 20.7352 13.2734H17.0372C15.3782 13.2734 14.0332 14.6184 14.0332 16.2775C14.0332 17.0726 14.3484 17.8353 14.9098 18.3984C15.4491 18.9393 15.6486 19.6836 15.5 20.3542C15.3477 21.042 14.8269 21.6373 14.0164 21.8012C13.3717 21.9317 12.7052 22 12.0234 22C6.50059 22 2.02344 17.5228 2.02344 12ZM12.0234 3.5C7.32902 3.5 3.52344 7.30558 3.52344 12C3.52344 16.6944 7.32902 20.5 12.0234 20.5C12.6047 20.5 13.1717 20.4418 13.7189 20.331C13.9076 20.2929 14.0023 20.18 14.0355 20.0297C14.0727 19.8622 14.028 19.6385 13.8476 19.4575C13.0059 18.6132 12.5332 17.4696 12.5332 16.2775C12.5332 13.79 14.5497 11.7734 17.0372 11.7734H20.5205C20.4004 7.18374 16.6421 3.5 12.0234 3.5Z',
  ] },
  themeLight: { w: 25, h: 25, d: [
    'M12.0234 2.5C12.4377 2.5 12.7734 2.83579 12.7734 3.25V4.75C12.7734 5.16421 12.4377 5.5 12.0234 5.5C11.6092 5.5 11.2734 5.16421 11.2734 4.75V3.25C11.2734 2.83579 11.6092 2.5 12.0234 2.5Z',
    'M6.52344 12.5C6.52344 9.46243 8.98587 7 12.0234 7C15.061 7 17.5234 9.46243 17.5234 12.5C17.5234 15.5376 15.061 18 12.0234 18C8.98587 18 6.52344 15.5376 6.52344 12.5ZM12.0234 8.5C9.8143 8.5 8.02344 10.2909 8.02344 12.5C8.02344 14.7091 9.8143 16.5 12.0234 16.5C14.2326 16.5 16.0234 14.7091 16.0234 12.5C16.0234 10.2909 14.2326 8.5 12.0234 8.5Z',
    'M19.0948 6.49127C19.3877 6.19837 19.3877 5.7235 19.0948 5.43061C18.8019 5.13771 18.327 5.13771 18.0341 5.43061L16.9735 6.49127C16.6806 6.78416 16.6806 7.25903 16.9735 7.55193C17.2664 7.84482 17.7412 7.84482 18.0341 7.55193L19.0948 6.49127Z',
    'M22.0234 12.5C22.0234 12.9142 21.6877 13.25 21.2734 13.25H19.7734C19.3592 13.25 19.0234 12.9142 19.0234 12.5C19.0234 12.0858 19.3592 11.75 19.7734 11.75H21.2734C21.6877 11.75 22.0234 12.0858 22.0234 12.5Z',
    'M18.0341 19.5694C18.327 19.8623 18.8019 19.8623 19.0948 19.5694C19.3877 19.2765 19.3877 18.8016 19.0948 18.5087L18.0341 17.4481C17.7412 17.1552 17.2664 17.1552 16.9735 17.4481C16.6806 17.741 16.6806 18.2158 16.9735 18.5087L18.0341 19.5694Z',
    'M12.0234 19.5C12.4377 19.5 12.7734 19.8358 12.7734 20.25V21.75C12.7734 22.1642 12.4377 22.5 12.0234 22.5C11.6092 22.5 11.2734 22.1642 11.2734 21.75V20.25C11.2734 19.8358 11.6092 19.5 12.0234 19.5Z',
    'M7.0733 18.5147C7.36619 18.2218 7.36619 17.7469 7.0733 17.454C6.78041 17.1612 6.30553 17.1612 6.01264 17.454L4.95198 18.5147C4.65909 18.8076 4.65909 19.2825 4.95198 19.5754C5.24487 19.8683 5.71975 19.8683 6.01264 19.5754L7.0733 18.5147Z',
    'M5.02344 12.5C5.02344 12.9142 4.68765 13.25 4.27344 13.25H2.77344C2.35922 13.25 2.02344 12.9142 2.02344 12.5C2.02344 12.0858 2.35922 11.75 2.77344 11.75H4.27344C4.68765 11.75 5.02344 12.0858 5.02344 12.5Z',
    'M6.01264 7.54596C6.30553 7.83885 6.78041 7.83885 7.0733 7.54596C7.36619 7.25306 7.36619 6.77819 7.0733 6.4853L6.01264 5.42463C5.71975 5.13174 5.24487 5.13174 4.95198 5.42463C4.65909 5.71753 4.65909 6.1924 4.95198 6.48529L6.01264 7.54596Z',
  ] },
  themeDark: { w: 25, h: 25, d: [
    'M13.7437 3.16931C13.5722 3.45567 13.6105 3.82095 13.8378 4.06542C15.0419 5.36059 15.7773 7.09456 15.7773 9.00196C15.7773 13.0071 12.5305 16.2539 8.52539 16.2539C6.61799 16.2539 4.88402 15.5185 3.58886 14.3144C3.34438 14.0871 2.97911 14.0487 2.69275 14.2203C2.40639 14.3918 2.26788 14.732 2.35295 15.0548C3.48212 19.3396 7.38274 22.5 12.0234 22.5C17.5463 22.5 22.0234 18.0229 22.0234 12.5C22.0234 7.85931 18.863 3.95868 14.5782 2.82951C14.2554 2.74444 13.9153 2.88296 13.7437 3.16931ZM16.4225 5.22521C18.881 6.71513 20.5234 9.41634 20.5234 12.5C20.5234 17.1944 16.7179 21 12.0234 21C8.93977 21 6.23857 19.3575 4.74865 16.8991C5.89214 17.4469 7.17321 17.7539 8.52539 17.7539C13.359 17.7539 17.2773 13.8355 17.2773 9.00196C17.2773 7.64977 16.9704 6.36871 16.4225 5.22521Z',
  ] },
  themeGreen: { w: 25, h: 24, d: [
    'M6.52344 2C8.89979 2 10.9664 3.32622 12.0234 5.27888C13.0805 3.32622 15.1471 2 17.5234 2H20.0234C20.4377 2 20.7734 2.33579 20.7734 2.75V5.25C20.7734 8.70178 17.9752 11.5 14.5234 11.5H12.7734L12.7734 21.2508C12.7734 21.665 12.4377 22.0008 12.0234 22.0008C11.6092 22.0008 11.2734 21.665 11.2734 21.2508L11.2734 11.5H9.52344C6.07166 11.5 3.27344 8.70178 3.27344 5.25V2.75C3.27344 2.33579 3.60922 2 4.02344 2H6.52344ZM11.2734 10V8.25C11.2734 5.62665 9.14679 3.5 6.52344 3.5H4.77344V5.25C4.77344 7.87335 6.90008 10 9.52344 10H11.2734ZM12.7734 10H14.5234C17.1468 10 19.2734 7.87335 19.2734 5.25V3.5H17.5234C14.9001 3.5 12.7734 5.62665 12.7734 8.25V10Z',
  ] },
  themePink: { w: 24, h: 24, d: [
    'M11.8227 4.77124L12 4.94862L12.1773 4.77135C14.4244 2.52427 18.0676 2.52427 20.3147 4.77134C22.5618 7.01842 22.5618 10.6616 20.3147 12.9087L13.591 19.6324C12.7123 20.5111 11.2877 20.5111 10.409 19.6324L3.6853 12.9086C1.43823 10.6615 1.43823 7.01831 3.6853 4.77124C5.93237 2.52417 9.5756 2.52417 11.8227 4.77124ZM10.762 5.8319C9.10073 4.17062 6.40725 4.17062 4.74596 5.8319C3.08468 7.49319 3.08468 10.1867 4.74596 11.848L11.4697 18.5718C11.7625 18.8647 12.2374 18.8647 12.5303 18.5718L19.254 11.8481C20.9153 10.1868 20.9153 7.49329 19.254 5.83201C17.5927 4.17072 14.8993 4.17072 13.238 5.83201L12.5304 6.53961C12.3897 6.68026 12.199 6.75928 12 6.75928C11.8011 6.75928 11.6104 6.68026 11.4697 6.53961L10.762 5.8319Z',
  ] },
};
const themePaths = {}; // name -> [Path2D], made on first use

/** Theme icon `name`, `s` the icon box, centred at (cx, cy). */
function themeIcon(name) {
  return (ctx, P, s, cx, cy) => {
    const { w, h, d } = THEME_PATHS[name];
    themePaths[name] ??= d.map((path) => new Path2D(path));
    const k = s / 24 / 0.86;
    ctx.save();
    ctx.translate(cx - (w / 2) * k, cy - (h / 2) * k);
    ctx.scale(k, k);
    for (const path of themePaths[name]) ctx.fill(path, 'evenodd');
    ctx.restore();
  };
}

// Camera Tracking's icons (eye/icons.js, every project's): SVG strings on a 24 grid, drawn from their paths
const cameraPaths = new Map(); // name -> [{ path, stroke, rule }], made on first use
function cameraGlyph(ctx, name, s, cx, cy) {
  if (!cameraPaths.has(name)) {
    const tags = [...cameraIcons[name].matchAll(/<path\b[^>]*>/g)].map(([tag]) => tag);
    cameraPaths.set(name, tags.map((tag) => ({ path: new Path2D(/\sd="([^"]+)"/.exec(tag)[1]), stroke: /\sstroke="/.test(tag), rule: /evenodd/.test(tag) ? 'evenodd' : 'nonzero' })));
  }
  const k = s / 24;
  ctx.save();
  ctx.translate(cx - 12 * k, cy - 12 * k);
  ctx.scale(k, k);
  ctx.lineWidth = 1.5;
  for (const { path, stroke, rule } of cameraPaths.get(name)) stroke ? ctx.stroke(path) : ctx.fill(path, rule);
  ctx.restore();
}

const DRAW = {
  ...Object.fromEntries(['camera', 'calibrate', 'more', 'headOn', 'headOff', 'eyeOn', 'eyeOff'].map((name) => [name, (ctx, P, s, cx, cy) => cameraGlyph(ctx, name, s, cx, cy)])),
  theme: themeIcon('theme'),
  themeLight: themeIcon('themeLight'),
  themeDark: themeIcon('themeDark'),
  themeGreen: themeIcon('themeGreen'),
  themePink: themeIcon('themePink'),
  resume(ctx, P) {
    ctx.fillStyle = ui.text;
    poly(ctx, P, [[0.32, 0.2], [0.8, 0.5], [0.32, 0.8]], { fill: true });
  },
  new(ctx, P) {
    plus(ctx, P, 0.5, 0.5, 0.3);
  },
  // New's grid modes (grids.js)
  gridTo(ctx, P) {
    cellGlyph(ctx, P, 'to');
  },
  gridRd(ctx, P) {
    cellGlyph(ctx, P, 'rd');
  },
  gridCube(ctx, P) {
    cellGlyph(ctx, P, 'cube');
  },
  gridHex(ctx, P) {
    cellGlyph(ctx, P, 'hex');
  },
  // the Header Label's: what the camera turns round
  orbitUser(ctx, P, s, cx, cy) {
    orbit(ctx, s, cx, cy, true);
  },
  orbitObject(ctx, P, s, cx, cy) {
    orbit(ctx, s, cx, cy, false);
  },
  load(ctx, P) {
    // open folder
    poly(ctx, P, [[0.12, 0.26], [0.38, 0.26], [0.46, 0.34], [0.84, 0.34], [0.84, 0.44], [0.12, 0.44]]);
    poly(ctx, P, [[0.12, 0.44], [0.9, 0.44], [0.8, 0.8], [0.12, 0.8]]);
  },
  file(ctx, P) {
    poly(ctx, P, [[0.26, 0.12], [0.6, 0.12], [0.76, 0.28], [0.76, 0.88], [0.26, 0.88]]);
    line(ctx, P, [[0.6, 0.12], [0.6, 0.28], [0.76, 0.28]]);
    line(ctx, P, [[0.36, 0.52], [0.66, 0.52]]);
    line(ctx, P, [[0.36, 0.68], [0.66, 0.68]]);
  },
  save(ctx, P, s) {
    floppy(ctx, P, s);
  },
  savenew(ctx, P, s) {
    // smaller floppy in the lower-left, "+" in the upper-right
    const P2 = (u, v) => P(u * 0.78, 0.22 + v * 0.78);
    floppy(ctx, P2, s * 0.78);
    plus(ctx, P, 0.82, 0.18, 0.12);
  },
  options(ctx, P, s, cx, cy) {
    const teeth = 8, ro = s * 0.4, ri = s * 0.3;
    ctx.beginPath();
    for (let i = 0; i < teeth * 4; i++) {
      const a = (i / (teeth * 4)) * Math.PI * 2 - Math.PI / (teeth * 4);
      const r = i % 4 === 1 || i % 4 === 2 ? ro : ri;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    circle(ctx, P, 0.5, 0.5, 0.12, s);
  },
  quit(ctx, P, s, cx, cy) {
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.04, s * 0.3, -Math.PI / 2 + 0.7, -Math.PI / 2 - 0.7 + Math.PI * 2);
    ctx.stroke();
    line(ctx, P, [[0.5, 0.14], [0.5, 0.48]]);
  },
  back(ctx, P) {
    line(ctx, P, [[0.8, 0.5], [0.22, 0.5]]);
    line(ctx, P, [[0.44, 0.28], [0.22, 0.5], [0.44, 0.72]]);
  },
  forward(ctx, P) {
    // Back's arrow, mirrored: marks a button that opens another menu screen
    line(ctx, P, [[0.2, 0.5], [0.78, 0.5]]);
    line(ctx, P, [[0.56, 0.28], [0.78, 0.5], [0.56, 0.72]]);
  },
  dropdown(ctx, P) {
    // a chevron: marks a button that opens a list of choices beneath it
    line(ctx, P, [[0.26, 0.38], [0.5, 0.62], [0.74, 0.38]]);
  },
  dropdownOpen(ctx, P) {
    line(ctx, P, [[0.26, 0.62], [0.5, 0.38], [0.74, 0.62]]);
  },
  check(ctx, P) {
    // the chosen option in a dropdown's list
    line(ctx, P, [[0.22, 0.52], [0.42, 0.72], [0.8, 0.3]]);
  },
  prev(ctx, P) {
    line(ctx, P, [[0.6, 0.24], [0.36, 0.5], [0.6, 0.76]]);
  },
  next(ctx, P) {
    line(ctx, P, [[0.4, 0.24], [0.64, 0.5], [0.4, 0.76]]);
  },
  soundOn(ctx, P, s) {
    speaker(ctx, P);
    const [cx, cy] = P(0.5, 0.5);
    for (const r of [0.16, 0.3]) {
      ctx.beginPath();
      ctx.arc(cx, cy, s * r, -0.75, 0.75);
      ctx.stroke();
    }
  },
  musicOn(ctx, P, s) {
    musicNote(ctx, P, s);
  },
  musicOff(ctx, P, s) {
    musicNote(ctx, P, s);
    line(ctx, P, [[0.18, 0.18], [0.82, 0.82]]); // struck through
  },
  soundOff(ctx, P) {
    speaker(ctx, P);
    line(ctx, P, [[0.62, 0.38], [0.86, 0.62]]);
    line(ctx, P, [[0.86, 0.38], [0.62, 0.62]]);
  },
  xr(ctx, P, s) {
    // headset seen from the front
    ctx.beginPath();
    const [x, y] = P(0.1, 0.3);
    const w = s * 0.8, h = s * 0.4, r = s * 0.12;
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.lineTo(...P(0.58, 0.7));
    ctx.quadraticCurveTo(...P(0.5, 0.56), ...P(0.42, 0.7));
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.stroke();
  },
  // View Mode (drawn to match 4d-viewer-threejs): a screen, the screen split in two, a phone,
  // and a phone turned sideways in a viewer (two lenses); XR: HMD Stereo uses the headset above
  monitor(ctx, P, s) {
    roundedRect(ctx, P, 0.115, 0.177, 0.77, 0.5, 0.073, s);
    ctx.stroke();
    line(ctx, P, [[0.5, 0.677], [0.5, 0.823]]);
    line(ctx, P, [[0.354, 0.823], [0.646, 0.823]]);
  },
  monitorSbs(ctx, P, s) {
    DRAW.monitor(ctx, P, s);
    line(ctx, P, [[0.5, 0.25], [0.5, 0.604]]);
    circle(ctx, P, 0.308, 0.427, 0.058, s, { fill: true });
    circle(ctx, P, 0.692, 0.427, 0.058, s, { fill: true });
  },
  monitorSbsFull(ctx, P, s) {
    // 3D: SBS (Full): the split screen with a whole, unsqueezed eye in each half
    DRAW.monitor(ctx, P, s);
    line(ctx, P, [[0.5, 0.25], [0.5, 0.604]]);
    circle(ctx, P, 0.308, 0.427, 0.116, s);
    circle(ctx, P, 0.692, 0.427, 0.116, s);
  },
  phone(ctx, P, s) {
    roundedRect(ctx, P, 0.281, 0.115, 0.438, 0.77, 0.083, s);
    ctx.stroke();
    line(ctx, P, [[0.448, 0.76], [0.552, 0.76]]);
  },
  phoneViewer(ctx, P, s) {
    roundedRect(ctx, P, 0.115, 0.281, 0.77, 0.438, 0.083, s);
    ctx.stroke();
    line(ctx, P, [[0.5, 0.281], [0.5, 0.719]]);
    circle(ctx, P, 0.308, 0.5, 0.0875, s);
    circle(ctx, P, 0.692, 0.5, 0.0875, s);
  },
  controls(ctx, P, s) {
    // gamepad outline, D-pad cross and two buttons
    poly(ctx, P, [
      [0.3, 0.3], [0.7, 0.3], [0.86, 0.36], [0.94, 0.66], [0.84, 0.78],
      [0.66, 0.64], [0.34, 0.64], [0.16, 0.78], [0.06, 0.66], [0.14, 0.36],
    ]);
    plus(ctx, P, 0.3, 0.47, 0.07);
    ctx.fillStyle = ui.text;
    circle(ctx, P, 0.66, 0.43, 0.04, s, { fill: true });
    circle(ctx, P, 0.74, 0.52, 0.04, s, { fill: true });
  },
  display(ctx, P, s) {
    // the screen on its stand, as Normal view's
    DRAW.monitor(ctx, P, s);
  },
  bgPass(ctx, P, s) {
    // framed landscape: see the real world
    roundedRect(ctx, P, 0.1, 0.2, 0.8, 0.6, 0.06, s);
    ctx.stroke();
    line(ctx, P, [[0.14, 0.72], [0.36, 0.46], [0.54, 0.64], [0.66, 0.54], [0.86, 0.74]]);
    circle(ctx, P, 0.68, 0.36, 0.06, s);
  },
  bgSky(ctx, P, s) {
    // a globe: the sky panorama wrapped all around
    circle(ctx, P, 0.5, 0.5, 0.34, s);
    line(ctx, P, [[0.16, 0.5], [0.84, 0.5]]);
    ctx.beginPath();
    ctx.ellipse(...P(0.5, 0.5), 0.15 * s, 0.34 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    line(ctx, P, [[0.23, 0.32], [0.77, 0.32]]);
    line(ctx, P, [[0.23, 0.68], [0.77, 0.68]]);
  },
  bgSolid(ctx, P, s) {
    roundedRect(ctx, P, 0.1, 0.2, 0.8, 0.6, 0.06, s);
    ctx.fillStyle = ui.text;
    ctx.globalAlpha *= 0.35;
    ctx.fill();
    ctx.globalAlpha /= 0.35;
    ctx.stroke();
  },
  matProcedural(ctx, P, s) {
    // hexagon block face with a crack and speckles: textured surface
    poly(ctx, P, HEX);
    line(ctx, P, [[0.34, 0.3], [0.46, 0.46], [0.42, 0.58], [0.56, 0.72]]);
    line(ctx, P, [[0.46, 0.46], [0.66, 0.42]]);
    ctx.fillStyle = ui.text;
    circle(ctx, P, 0.66, 0.62, 0.035, s, { fill: true });
    circle(ctx, P, 0.3, 0.56, 0.035, s, { fill: true });
  },
  matSimple(ctx, P) {
    // hexagon block face with a crack, no speckles: a pattern without the fine detail
    poly(ctx, P, HEX);
    line(ctx, P, [[0.34, 0.3], [0.46, 0.46], [0.42, 0.58], [0.56, 0.72]]);
    line(ctx, P, [[0.46, 0.46], [0.66, 0.42]]);
  },
  matSolid(ctx, P) {
    // hexagon block face filled flat
    ctx.fillStyle = ui.text;
    ctx.globalAlpha *= 0.35;
    poly(ctx, P, HEX, { fill: true });
    ctx.globalAlpha /= 0.35;
    poly(ctx, P, HEX);
  },
  aoOn(ctx, P) {
    // two blocks meeting in a corner, with a shadow wedge where they meet
    poly(ctx, P, [[0.14, 0.2], [0.44, 0.2], [0.44, 0.82], [0.14, 0.82]]);
    poly(ctx, P, [[0.44, 0.52], [0.86, 0.52], [0.86, 0.82], [0.44, 0.82]]);
    ctx.fillStyle = ui.text;
    ctx.globalAlpha *= 0.55;
    poly(ctx, P, [[0.44, 0.34], [0.44, 0.52], [0.66, 0.52]], { fill: true });
  },
  aoOff(ctx, P) {
    // the same two blocks, no shadow
    poly(ctx, P, [[0.14, 0.2], [0.44, 0.2], [0.44, 0.82], [0.14, 0.82]]);
    poly(ctx, P, [[0.44, 0.52], [0.86, 0.52], [0.86, 0.82], [0.44, 0.82]]);
  },
  refractionOn(ctx, P) {
    // a gem with a ray of light bent as it passes through
    poly(ctx, P, GEM);
    line(ctx, P, [[0.06, 0.36], [0.3, 0.46], [0.7, 0.62], [0.94, 0.86]]);
  },
  refractionOff(ctx, P) {
    // the same gem, the ray going straight through
    poly(ctx, P, GEM);
    line(ctx, P, [[0.06, 0.36], [0.94, 0.72]]);
  },
  speed(ctx, P, s) {
    // speedometer: an arc with a needle
    const [cx, cy] = P(0.5, 0.64);
    ctx.beginPath();
    ctx.arc(cx, cy, 0.34 * s, Math.PI, 2 * Math.PI);
    ctx.stroke();
    line(ctx, P, [[0.5, 0.64], [0.72, 0.42]]);
    ctx.fillStyle = ui.text;
    circle(ctx, P, 0.5, 0.64, 0.05, s, { fill: true });
  },
  creativeOn(ctx, P) {
    // Creative: a block (cube, in outline) with a plus beside it: blocks to place
    line(ctx, P, [[0.14, 0.4], [0.5, 0.4], [0.5, 0.84], [0.14, 0.84], [0.14, 0.4]]);
    line(ctx, P, [[0.14, 0.4], [0.3, 0.26], [0.64, 0.26], [0.5, 0.4]]);
    line(ctx, P, [[0.64, 0.26], [0.64, 0.68], [0.5, 0.84]]);
    line(ctx, P, [[0.8, 0.08], [0.8, 0.36]]);
    line(ctx, P, [[0.66, 0.22], [0.94, 0.22]]);
  },
  creativeOff(ctx, P, s) {
    // the same block, struck through
    line(ctx, P, [[0.14, 0.4], [0.5, 0.4], [0.5, 0.84], [0.14, 0.84], [0.14, 0.4]]);
    line(ctx, P, [[0.14, 0.4], [0.3, 0.26], [0.64, 0.26], [0.5, 0.4]]);
    line(ctx, P, [[0.64, 0.26], [0.64, 0.68], [0.5, 0.84]]);
    line(ctx, P, [[0.16, 0.9], [0.86, 0.14]]);
  },
  rainOn(ctx, P, s) {
    cloud(ctx, P, s);
    for (const u of [0.34, 0.5, 0.66]) line(ctx, P, [[u, 0.64], [u - 0.05, 0.8]]); // falling drops
  },
  fogOn(ctx, P) {
    // three wavy bands of mist
    for (const v of [0.34, 0.5, 0.66]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) pts.push([0.16 + i * 0.085, v + Math.sin(i * 1.3 + v * 9) * 0.035]);
      line(ctx, P, pts);
    }
  },
  aaOn(ctx, P) {
    // Anti-aliasing: a smooth diagonal edge
    line(ctx, P, [[0.16, 0.84], [0.84, 0.16]]);
    ctx.globalAlpha *= 0.4;
    line(ctx, P, [[0.16, 0.66], [0.66, 0.16]]); // (its soft fringe)
    line(ctx, P, [[0.34, 0.84], [0.84, 0.34]]);
  },
  vsyncOn(ctx, P) {
    // VSync: a display, and in it a frame edge running straight down (no tearing)
    line(ctx, P, [[0.14, 0.2], [0.86, 0.2], [0.86, 0.68], [0.14, 0.68], [0.14, 0.2]]);
    line(ctx, P, [[0.5, 0.68], [0.5, 0.82]]);
    line(ctx, P, [[0.34, 0.82], [0.66, 0.82]]);
    line(ctx, P, [[0.44, 0.3], [0.44, 0.58]]);
  },
  brightness(ctx, P) {
    // Brightness: a sun, a circle and its rays
    const pts = [];
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2; pts.push([0.5 + 0.17 * Math.cos(a), 0.5 + 0.17 * Math.sin(a)]); }
    line(ctx, P, pts);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      line(ctx, P, [[0.5 + 0.27 * c, 0.5 + 0.27 * s], [0.5 + 0.38 * c, 0.5 + 0.38 * s]]);
    }
  },
  xrResolution(ctx, P) {
    // XR Resolution: a pixel grid, its cells coarser toward one corner
    line(ctx, P, [[0.16, 0.16], [0.84, 0.16], [0.84, 0.84], [0.16, 0.84], [0.16, 0.16]]);
    line(ctx, P, [[0.5, 0.16], [0.5, 0.84]]);
    line(ctx, P, [[0.16, 0.5], [0.84, 0.5]]);
    ctx.globalAlpha *= 0.5;
    line(ctx, P, [[0.33, 0.16], [0.33, 0.5]]);
    line(ctx, P, [[0.16, 0.33], [0.5, 0.33]]);
  },
  vsyncOff(ctx, P) {
    // the same display, its picture torn: the edge jumps sideways halfway down
    line(ctx, P, [[0.14, 0.2], [0.86, 0.2], [0.86, 0.68], [0.14, 0.68], [0.14, 0.2]]);
    line(ctx, P, [[0.5, 0.68], [0.5, 0.82]]);
    line(ctx, P, [[0.34, 0.82], [0.66, 0.82]]);
    line(ctx, P, [[0.4, 0.3], [0.4, 0.44]]);
    line(ctx, P, [[0.56, 0.44], [0.56, 0.58]]);
    ctx.globalAlpha *= 0.4;
    line(ctx, P, [[0.22, 0.44], [0.78, 0.44]]); // (the tear)
    ctx.globalAlpha /= 0.4;
  },
  aaOff(ctx, P) {
    // the same edge, jagged: stair steps
    line(ctx, P, [[0.16, 0.84], [0.16, 0.67], [0.33, 0.67], [0.33, 0.5], [0.5, 0.5], [0.5, 0.33], [0.67, 0.33], [0.67, 0.16], [0.84, 0.16]]);
  },
  healthOn(ctx, P) {
    // Show Health: three bars, stacked, filled to different lengths
    for (const [v, f] of [[0.3, 0.84], [0.5, 0.6], [0.7, 0.72]]) {
      line(ctx, P, [[0.16, v], [0.84, v]]);
      ctx.lineWidth *= 2.2;
      line(ctx, P, [[0.16, v], [f, v]]);
      ctx.lineWidth /= 2.2;
    }
  },
  healthOff(ctx, P, s) {
    DRAW.healthOn(ctx, P, s);
    line(ctx, P, [[0.2, 0.84], [0.8, 0.16]]); // struck through
  },
  fogOff(ctx, P, s) {
    DRAW.fogOn(ctx, P, s);
    line(ctx, P, [[0.2, 0.84], [0.8, 0.16]]); // struck through
  },
  rainOff(ctx, P, s) {
    cloud(ctx, P, s);
    line(ctx, P, [[0.2, 0.84], [0.8, 0.24]]); // struck through
  },
  gear(ctx, P, s, cx, cy) {
    // Options: the gear at Lineicons' full size, as every project shows it: 20/24 of the icon's
    // whole square (`s` is 0.86 of that square in menuItemIconURL)
    drawMenuIcon(ctx, cx, cy, (s * 20) / 24 / 0.86, ui.text);
  },
  debug(ctx, P, s) {
    // terminal window with a ">_" prompt
    roundedRect(ctx, P, 0.12, 0.2, 0.76, 0.6, 0.07, s);
    ctx.stroke();
    line(ctx, P, [[0.12, 0.34], [0.88, 0.34]]);
    line(ctx, P, [[0.24, 0.46], [0.36, 0.56], [0.24, 0.66]]);
    line(ctx, P, [[0.44, 0.68], [0.62, 0.68]]);
  },
  renderBlocky(ctx, P) {
    // Rendering: Blocky — a faceted block: hexagon with an inset hexagon, joined at the corners
    const inner = HEX.map(([u, v]) => [0.5 + (u - 0.5) * 0.6, 0.5 + (v - 0.5) * 0.6]);
    poly(ctx, P, HEX);
    poly(ctx, P, inner);
    HEX.forEach((p, i) => line(ctx, P, [p, inner[i]]));
  },
  renderSmooth(ctx, P, s) {
    // Rendering: Smooth — a round blob with a curved highlight
    circle(ctx, P, 0.5, 0.5, 0.34, s);
    const arc = [];
    for (let a = 200; a <= 260; a += 10) {
      const r = (a * Math.PI) / 180;
      arc.push([0.5 + 0.22 * Math.cos(r), 0.5 + 0.22 * Math.sin(r)]);
    }
    line(ctx, P, arc);
  },
  about(ctx, P, s) {
    // an i in a circle (the circle as Accessibility's)
    circle(ctx, P, 0.5, 0.5, 0.4, s);
    circle(ctx, P, 0.5, 0.31, 0.045, s, { fill: true });
    line(ctx, P, [[0.5, 0.46], [0.5, 0.71]]);
  },
  other(ctx, P, s) {
    // three dots in a circle (the circle as Accessibility's and About's)
    circle(ctx, P, 0.5, 0.5, 0.4, s);
    for (const x of [0.3, 0.5, 0.7]) circle(ctx, P, x, 0.5, 0.05, s, { fill: true });
  },
  accessibility(ctx, P, s) {
    // a figure with open arms, in a circle
    circle(ctx, P, 0.5, 0.5, 0.4, s);
    circle(ctx, P, 0.5, 0.27, 0.06, s, { fill: true });
    line(ctx, P, [[0.26, 0.4], [0.74, 0.4]]); // arms
    line(ctx, P, [[0.5, 0.4], [0.5, 0.58]]); // body
    line(ctx, P, [[0.38, 0.78], [0.5, 0.58], [0.62, 0.78]]); // legs
  },
  vibrationOn(ctx, P, s) {
    // Vibration (xr-music-threejs's, as every project's): a controller between buzz marks
    roundedRect(ctx, P, 8 / 24, 4 / 24, 8 / 24, 16 / 24, 2.5 / 24, s);
    ctx.stroke();
    const zig = [[4.75, 8.5], [3, 10.25], [4.75, 12], [3, 13.75], [4.75, 15.5]];
    line(ctx, P, zig.map(([x, y]) => [x / 24, y / 24]));
    line(ctx, P, zig.map(([x, y]) => [1 - x / 24, y / 24]));
  },
  vibrationOff(ctx, P, s) {
    // the marks gone, and a slash through it
    roundedRect(ctx, P, 8 / 24, 4 / 24, 8 / 24, 16 / 24, 2.5 / 24, s);
    ctx.stroke();
    line(ctx, P, [[3.5 / 24, 3.5 / 24], [20.5 / 24, 20.5 / 24]]);
  },
  textSize(ctx, P) {
    // a large and a small "A"
    line(ctx, P, [[0.12, 0.8], [0.33, 0.2], [0.54, 0.8]]);
    line(ctx, P, [[0.2, 0.58], [0.46, 0.58]]);
    line(ctx, P, [[0.6, 0.78], [0.74, 0.42], [0.88, 0.78]]);
    line(ctx, P, [[0.66, 0.64], [0.82, 0.64]]);
  },
  cameraNormal(ctx, P) {
    orbitArrow(ctx, P, 1);
  },
  cameraInvert(ctx, P) {
    orbitArrow(ctx, P, -1);
  },
  edit(ctx, P) {
    // the Edit panel's button: physics-sandbox-threejs's pencil (a 24-unit drawing)
    const p = (x, y) => [x / 24, y / 24];
    line(ctx, P, [p(15.75, 4.75), p(19.25, 8.25), p(8.5, 19), p(5, 19), p(5, 15.5), p(15.75, 4.75), p(19.25, 8.25)]);
    line(ctx, P, [p(13.25, 7.25), p(16.75, 10.75)]);
  },
  controllerGuideOn(ctx, P, s, cx, cy) {
    // XR Control Guides: Lineicons' gamepad, as in 4d-viewer-threejs
    gamepad(ctx, s, cx, cy);
  },
  controllerGuideOff(ctx, P, s, cx, cy) {
    gamepad(ctx, s, cx, cy);
    line(ctx, P, [[0.15, 0.15], [0.85, 0.85]]); // struck through
  },
  inputMouse(ctx, P, s, cx, cy) {
    mouseGlyph(ctx, s, cx, cy);
  },
  inputTouch(ctx, P, s, cx, cy) {
    inputGlyph(ctx, s, cx, cy, 'touch');
  },
  inputPad(ctx, P, s) {
    DRAW.controls(ctx, P, s);
  },
  inputXR(ctx, P, s, cx, cy) {
    inputGlyph(ctx, s, cx, cy, 'xr');
  },
  gyroOn(ctx, P, s, cx, cy) {
    // Options → Controls → Gyro Turning (and its settings)
    gyro(ctx, s, cx, cy);
  },
  gyroOff(ctx, P, s, cx, cy) {
    gyro(ctx, s, cx, cy);
    line(ctx, P, [[0.15, 0.15], [0.85, 0.85]]); // struck through
  },
  stereoDepth(ctx, P) {
    // Depth: two frames offset, one before the other (the two eyes' views)
    line(ctx, P, [[0.14, 0.3], [0.62, 0.3], [0.62, 0.78], [0.14, 0.78], [0.14, 0.3]]);
    ctx.globalAlpha *= 0.55;
    line(ctx, P, [[0.38, 0.18], [0.86, 0.18], [0.86, 0.66], [0.62, 0.66]]);
    line(ctx, P, [[0.38, 0.18], [0.38, 0.3]]);
  },
  stereoConvergence(ctx, P, s) {
    // Convergence: two eyes' lines of sight meeting at a point
    circle(ctx, P, 0.24, 0.8, 0.07, s);
    circle(ctx, P, 0.76, 0.8, 0.07, s);
    line(ctx, P, [[0.27, 0.72], [0.5, 0.2], [0.73, 0.72]]);
    circle(ctx, P, 0.5, 0.2, 0.05, s, { fill: true });
  },
  guidesOn(ctx, P, s) {
    // Direction Guides: a creature (a block), a line out from it, and the dot it's heading for
    poly(ctx, P, [[0.12, 0.6], [0.4, 0.6], [0.4, 0.88], [0.12, 0.88]]);
    line(ctx, P, [[0.26, 0.74], [0.74, 0.26]]);
    circle(ctx, P, 0.76, 0.24, 0.09, s, { fill: true });
  },
  guidesOff(ctx, P, s) {
    poly(ctx, P, [[0.12, 0.6], [0.4, 0.6], [0.4, 0.88], [0.12, 0.88]]);
    circle(ctx, P, 0.76, 0.24, 0.09, s);
    line(ctx, P, [[0.56, 0.86], [0.9, 0.52]]); // struck through
  },
  internalOn(ctx, P) {
    // View Internal: a see-through (faint) body with the blocks inside it showing
    ctx.globalAlpha *= 0.5;
    poly(ctx, P, [[0.12, 0.2], [0.88, 0.2], [0.88, 0.8], [0.12, 0.8]]);
    ctx.globalAlpha /= 0.5;
    poly(ctx, P, [[0.24, 0.38], [0.44, 0.38], [0.44, 0.62], [0.24, 0.62]], { fill: true });
    poly(ctx, P, [[0.56, 0.38], [0.76, 0.38], [0.76, 0.62], [0.56, 0.62]], { fill: true });
  },
  internalOff(ctx, P) {
    // the body solid: nothing inside showing
    poly(ctx, P, [[0.12, 0.2], [0.88, 0.2], [0.88, 0.8], [0.12, 0.8]]);
    ctx.globalAlpha *= 0.35;
    poly(ctx, P, [[0.12, 0.2], [0.88, 0.2], [0.88, 0.8], [0.12, 0.8]], { fill: true });
  },
  performance(ctx, P, s, cx, cy) {
    // the Performance panel (threejs-ui's `load`: here that's File → Load's name)
    gauge(ctx, s, cx, cy);
  },
  graphs(ctx, P) {
    // Debug → Graphs: axes, and a line wandering up and down across them
    line(ctx, P, [[0.16, 0.14], [0.16, 0.84], [0.88, 0.84]]);
    line(ctx, P, [[0.22, 0.66], [0.38, 0.46], [0.52, 0.58], [0.68, 0.3], [0.84, 0.4]]);
  },
  inspector(ctx, P, s) {
    // Debug → Inspector: a magnifying glass
    circle(ctx, P, 0.43, 0.43, 0.24, s);
    line(ctx, P, [[0.6, 0.6], [0.82, 0.82]]);
  },
  logging(ctx, P) {
    // Debug → Logging: lines of text of different lengths
    for (const [v, w] of [[0.24, 0.6], [0.4, 0.72], [0.56, 0.48], [0.72, 0.66]]) line(ctx, P, [[0.16, v], [0.16 + w, v]]);
  },
  info(ctx, P, s) {
    circle(ctx, P, 0.5, 0.5, 0.36, s);
    line(ctx, P, [[0.5, 0.46], [0.5, 0.7]]);
    ctx.fillStyle = ui.text;
    circle(ctx, P, 0.5, 0.32, 0.05, s, { fill: true });
  },
};

export const MENU_ICON_NAMES = Object.keys(DRAW);

/** Draws menu icon `name` in a size×size box centred at (cx, cy). */
export function drawMenuItemIcon(ctx, name, cx, cy, size, { alpha = 1 } = {}) {
  const fn = DRAW[name];
  if (!fn) return;
  const x0 = cx - size / 2, y0 = cy - size / 2;
  const P = (u, v) => [x0 + u * size, y0 + v * size];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.5, size * 0.075);
  ctx.strokeStyle = ui.text;
  ctx.fillStyle = ui.text;
  fn(ctx, P, size, cx, cy);
  ctx.restore();
}

const cache = new Map();
/** PNG data URL of a menu icon (for the DOM menus). */
export function menuItemIconURL(name, size = 64) {
  const k = `${name}:${size}:${ui.text}`;
  if (!cache.has(k)) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    drawMenuItemIcon(cv.getContext('2d'), name, size / 2, size / 2, size * 0.86);
    cache.set(k, cv.toDataURL());
  }
  return cache.get(k);
}
