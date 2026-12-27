import { cameraIcons } from './eye/icons.js';

// The Camera Tracking panel's icons (eye/CameraPanel.jsx), as the other projects' Icon.jsx; the menus' own are game/menuIcons.js.
export default function Icon({ name }) {
  return <span className="icon" dangerouslySetInnerHTML={{ __html: cameraIcons[name] ?? '' }} />;
}
