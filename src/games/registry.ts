import type { GameDef } from '../shell/types';
import { game2048 } from './g2048';
import { blocks } from './blocks';
import { minesweeper } from './minesweeper';

export const GAMES: GameDef[] = [minesweeper, blocks, game2048];
