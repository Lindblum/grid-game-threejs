// The Debug panel's content, shared by the browser's Debug panel (App.jsx) and the XR one
// (xrPanels.js SidePanel), as a menu like Options' (menuModel): each section a button
// ("Title: summary", a chevron) whose content opens beneath it: `rows` (a box of key / value
// readouts), `log` (the recent console log, newest last) or `graph` (popGraph.js: block counts, turn by turn).
import { debugSections } from './debugSections.js';
import { getLogs, getLogVersion } from './debugLog.js';
import { GRAPH_VIEW } from './popGraph.js';

/** Debug's menu for `engine`, with up to `logLimit` log lines. { title, items }. */
export function debugModel(engine, logLimit = 1000) {
  const collapsed = debugSections.getSnapshot();
  const info = engine.debugInfo();
  const logs = getLogs(logLimit);
  const section = (id, icon, title, summary, content) => ({
    id: `section:${id}`,
    icon,
    label: summary ? `${title}: ${summary}` : title,
    section: { open: !collapsed[id], items: [], ...content },
  });
  return {
    title: 'Debug',
    items: [
      section('graphs', 'graphs', 'Graphs', engine.popHistory.turns.length ? `${engine.popHistory.turns.length} turns` : null, graphContent(engine)),
      section('inspector', 'inspector', 'Inspector', info.title, info.rows.length ? { rows: info.rows.map(([k, v]) => [k, String(v)]) } : {}), // (nothing to inspect: no box)
      section('logging', 'logging', 'Logging', `${logs.length} lines`, { log: logs, logVersion: getLogVersion() }),
    ],
  };
}

/** Debug → Graphs' content: the graph (popGraph.js; drawn with its zoom and the blocks' icons in the game's look), then its zoom sliders. */
function graphContent(engine) {
  const view = engine.state.graphView;
  return {
    graph: engine.popHistory,
    graphVersion: engine.popHistory.version,
    graphView: view,
    graphStyle: { materials: engine.state.materials, smooth: engine.state.smoothRendering },
    items: Object.entries(GRAPH_VIEW).map(([k, spec]) => ({
      id: `graph:${k}`,
      icon: spec.icon,
      label: `${spec.label}: ${k === 'zoom' ? `${view[k]}×` : view[k]}`,
      slider: { min: spec.min, max: spec.max, step: spec.step, value: view[k] },
    })),
  };
}
