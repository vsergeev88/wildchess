import { applyMove, createPosition, deathWinner, inCheck, isDead, legalMoves, opposite, positionKey } from './board.ts'
import type { GameResult, Match, Move, PieceType, Position } from './types.ts'

export function inspect(pos: Position, repetitions: number): GameResult | null {
  const winner = deathWinner(pos.board)
  if (winner) return { type: 'death', winner }
  const moves = legalMoves(pos)
  const check = inCheck(pos, pos.turn)
  if (moves.length === 0 && check) return { type: 'mate', winner: opposite(pos.turn) }
  if (moves.length === 0) return { type: 'stalemate' }
  if (pos.halfmove >= 100) return { type: 'fifty' }
  if (repetitions >= 3) return { type: 'repetition' }
  if (isDead(pos.board)) return { type: 'dead' }
  return null
}

export function startMatch(white: PieceType[], black: PieceType[]): Match {
  const pos = createPosition(white, black)
  const rep = new Map<string, number>([[positionKey(pos), 1]])
  return { pos, moves: [], rep, result: inspect(pos, 1) }
}

export function playMove(match: Match, move: Move): Match {
  const pos = applyMove(match.pos, move)
  const stamp = positionKey(pos)
  const rep = new Map(match.rep)
  const count = (rep.get(stamp) ?? 0) + 1
  rep.set(stamp, count)
  return {
    pos,
    moves: [...match.moves, move],
    rep,
    result: inspect(pos, count),
  }
}

export function replay(white: PieceType[], black: PieceType[], moves: Move[]): Match {
  let match = startMatch(white, black)
  for (const move of moves) match = playMove(match, move)
  return match
}
