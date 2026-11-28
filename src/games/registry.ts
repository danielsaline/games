import type { GameDef } from '../shell/types';
import { game2048 } from './g2048';
import { blocks } from './blocks';
import { bubbles } from './bubbles';
import { checkers } from './checkers';
import { mahjong } from './mahjong';
import { minesweeper } from './minesweeper';
import { solitaire } from './solitaire';
import { sudoku } from './sudoku';

export const GAMES: GameDef[] = [minesweeper, blocks, solitaire, sudoku, checkers, mahjong, bubbles, game2048];
