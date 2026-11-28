import type { GameDef } from '../shell/types';
import { game2048 } from './g2048';
import { blocks } from './blocks';
import { checkers } from './checkers';
import { minesweeper } from './minesweeper';
import { solitaire } from './solitaire';
import { sudoku } from './sudoku';

export const GAMES: GameDef[] = [minesweeper, blocks, solitaire, sudoku, checkers, game2048];
