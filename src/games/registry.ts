import type { GameDef } from '../shell/types';
import { game2048 } from './g2048';
import { minesweeper } from './minesweeper';

export const GAMES: GameDef[] = [minesweeper, game2048];
