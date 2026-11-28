import '@fontsource/silkscreen/400.css';
import './styles/base.css';
import { registerSW } from 'virtual:pwa-register';
import { GAMES } from './games/registry';
import { renderHome } from './shell/home';
import { applyDeskColor, SYSTEM_APPS } from './shell/system';
import { renderWindow } from './shell/window';

registerSW({ immediate: true });
applyDeskColor();

// iOS: block pinch and double-tap zoom, and the long-press callout.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());

const root = document.getElementById('app')!;
let teardown: (() => void) | null = null;

// Hash routes: "#/" is the desktop, "#/<game-id>" opens a game.
function route() {
  teardown?.();
  const id = location.hash.replace(/^#\/?/, '');
  const game = GAMES.find((g) => g.id === id) ?? SYSTEM_APPS.find((a) => a.id === id);
  teardown = game
    ? renderWindow(root, game, () => { location.hash = '/'; })
    : renderHome(root, GAMES, (gid) => { location.hash = `/${gid}`; });
}

window.addEventListener('hashchange', route);
route();
