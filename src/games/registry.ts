import type { GameDef } from '../shell/types';
import { game2048 } from './g2048';
import { blocks } from './blocks';
import { minesweeper } from './minesweeper';
import { solitaire } from './solitaire';

export const GAMES: GameDef[] = [minesweeper, blocks, solitaire, game2048];
