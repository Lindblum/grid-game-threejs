// Options → About (threejs-ui): what this is, which build, what it's made with and from, and what stays on
// the device, as a well's rows: [name, value, 0 (as many lines as it takes)]. The version, commit and
// date come from the build (vite.config.js); three's and React's versions from themselves.

import { REVISION } from 'three';
import { version as REACT } from 'react';

const { version, commit, date } = __BUILD__;

const SOURCE = 'github.com/lindblum/grid-game-threejs';
/** The rows whose value is a link (windowed; in XR it's text: a page opened would leave the session). */
export const ABOUT_LINKS = { Source: `https://${SOURCE}` };
/** A link's id in the menu, for the keys and gamepad: this, then its address. */
export const LINK_PREFIX = 'link:';
/** Opens link `id`'s page in a new tab. (A gamepad's press may be refused by the browser: it isn't a click.) */
export const openLink = (id) => window.open(id.slice(LINK_PREFIX.length), '_blank', 'noopener');

export const aboutRows = (title) => [
  [title, 'A world of blocks on a grid, and the creatures living in it', 0],
  ['Version', commit ? `${version} (${commit}), ${date}` : `${version} (development)`, 0],
  ['Built With', `three.js r${REVISION}, React ${REACT}, MediaPipe, Lineicons`, 0],
  ['Source', SOURCE, 0],
  ['Assets', 'Sky: ESO/S. Brunier (CC BY 4.0), recoloured. Face model: MediaPipe (Google)', 0],
  ['Privacy', 'Options are kept in a cookie in this browser. Worlds you save go to the computer running the game, and nowhere else. The camera, if you turn it on, is read on this device and never sent', 0],
];
