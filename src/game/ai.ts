import { applyMove, deathWinner, fileOf, inCheck, isDead, legalMoves, positionKey, rankOf } from './board.ts'
import type { Move, PieceType, Position } from './types.ts'

const MATERIAL: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  d: 900,
  s: 320,
  k: 0,
}

export function chooseMove(pos: Position, history: Map<string, number>): Move | null {
  if (deathWinner(pos.board)) return null
  const moves = orderMoves(pos, legalMoves(pos))
  if (moves.length === 0) return null
  const rep = new Map(history)
  const deadline = Date.now() + 480
  let best = moves[0]
  try {
    for (let depth = 1; depth <= 4; depth++) {
      best = searchRoot(pos, moves, depth, deadline, rep)
    }
  } catch (error) {
    if (!isTimeout(error)) throw error
  }
  return best
}

function searchRoot(
  pos: Position,
  moves: Move[],
  depth: number,
  deadline: number,
  rep: Map<string, number>,
): Move {
  let bestMove = moves[0]
  let bestScore = -Infinity
  let alpha = -Infinity
  const beta = Infinity
  for (const move of moves) {
    if (bestScore > -Infinity && Date.now() > deadline) throw new Error('time')
    const next = applyMove(pos, move)
    const score = -negamax(next, depth - 1, -beta, -alpha, 1, deadline, rep)
    if (score > bestScore) {
      bestScore = score
      bestMove = move
      alpha = score
    }
  }
  return bestMove
}

function negamax(
  pos: Position,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  deadline: number,
  rep: Map<string, number>,
): number {
  if (Date.now() > deadline) throw new Error('time')
  if (deathWinner(pos.board)) return -100000 + ply
  const stamp = positionKey(pos)
  const seen = (rep.get(stamp) ?? 0) + 1
  if (seen >= 3 || pos.halfmove >= 100 || isDead(pos.board)) return 0
  const check = inCheck(pos, pos.turn)
  const moves = legalMoves(pos)
  if (moves.length === 0) return check ? -100000 + ply : 0
  if (depth === 0) return quiesce(pos, alpha, beta, ply, deadline, rep)
  rep.set(stamp, seen)
  let best = -Infinity
  try {
    for (const move of orderMoves(pos, moves)) {
      const next = applyMove(pos, move)
      const score = -negamax(next, depth - 1, -beta, -alpha, ply + 1, deadline, rep)
      if (score > best) best = score
      if (score > alpha) alpha = score
      if (alpha >= beta) break
    }
  } finally {
    rep.set(stamp, seen - 1)
  }
  return best
}

function quiesce(
  pos: Position,
  alpha: number,
  beta: number,
  ply: number,
  deadline: number,
  rep: Map<string, number>,
): number {
  if (Date.now() > deadline) throw new Error('time')
  if (deathWinner(pos.board)) return -100000 + ply
  const stamp = positionKey(pos)
  const seen = (rep.get(stamp) ?? 0) + 1
  if (seen >= 3 || pos.halfmove >= 100 || isDead(pos.board)) return 0
  const check = inCheck(pos, pos.turn)
  const moves = legalMoves(pos)
  if (moves.length === 0) return check ? -100000 + ply : 0
  const tactical = check
    ? moves
    : moves.filter(
        (move) =>
          (move.captured !== null && move.captured.color !== pos.turn) ||
          move.enPassant ||
          move.promotion !== null || winsByDeath(move),
      )
  if (!check) {
    const stand = evaluate(pos)
    if (stand >= beta) return beta
    if (stand > alpha) alpha = stand
  }
  if (tactical.length === 0) return alpha
  rep.set(stamp, seen)
  try {
    for (const move of orderMoves(pos, tactical)) {
      const score = -quiesce(applyMove(pos, move), -beta, -alpha, ply + 1, deadline, rep)
      if (score >= beta) return beta
      if (score > alpha) alpha = score
    }
  } finally {
    rep.set(stamp, seen - 1)
  }
  return alpha
}

function evaluate(pos: Position): number {
  let score = 0
  for (let sq = 0; sq < 64; sq++) {
    const piece = pos.board[sq]
    if (!piece) continue
    const file = fileOf(sq)
    const rank = piece.color === 'w' ? rankOf(sq) : 7 - rankOf(sq)
    const center = 3.5 - Math.abs(file - 3.5) + (3.5 - Math.abs(rank - 3.5))
    let placement = 0
    if (piece.type === 'p') placement = rank * 6 + center * 2
    else if (piece.type === 'd') placement = rank * rank * 12
    else if (piece.type === 'n' || piece.type === 'b' || piece.type === 's') placement = center * 8
    else if (piece.type === 'r') placement = rank * 2
    else if (piece.type === 'q') placement = center * 3
    else placement = (rank === 0 ? 14 : 0) + (3.5 - Math.abs(file - 3.5))
    const value = MATERIAL[piece.type] + placement
    score += piece.color === 'w' ? value : -value
  }
  return pos.turn === 'w' ? score : -score
}

function orderMoves(pos: Position, moves: Move[]): Move[] {
  return moves
    .slice()
    .sort((a, b) => moveScore(pos, b) - moveScore(pos, a) || Math.random() - 0.5)
}

function winsByDeath(move: Move): boolean {
  return move.piece === 'd' && (move.to < 8 || move.to >= 56)
}

function moveScore(pos: Position, move: Move): number {
  if (winsByDeath(move)) return 10000
  if (move.promotion === 'q') return 4000
  if (move.promotion) return 3000
  if (move.enPassant) return 2000
  if (move.captured) {
    if (move.captured.color === pos.turn) return -MATERIAL[move.captured.type]
    return 2000 + MATERIAL[move.captured.type]
  }
  return 0
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.message === 'time'
}
