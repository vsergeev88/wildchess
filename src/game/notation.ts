import { applyMove, fileOf, inCheck, legalMoves, rankOf, squareName } from './board.ts'
import type { Move, PieceType, Position } from './types.ts'

const RU: Record<Exclude<PieceType, 'p'>, string> = {
  k: 'Кр',
  q: 'Ф',
  r: 'Л',
  b: 'С',
  n: 'К',
  d: 'См',
  s: 'Щ',
}

export function formatMove(pos: Position, move: Move, letters: Record<Exclude<PieceType, 'p'>, string> = RU): string {
  const mark = (type: PieceType) => (type === 'p' ? '' : letters[type])
  const next = applyMove(pos, move)
  const check = inCheck(next, next.turn)
  const mate = check && legalMoves(next).length === 0
  const suffix = mate ? '#' : check ? '+' : ''
  if (move.piece === 'p') {
    const capture = move.captured || move.enPassant
    const core = capture
      ? `${String.fromCharCode(97 + fileOf(move.from))}x${squareName(move.to)}`
      : squareName(move.to)
    const promo = move.promotion ? mark(move.promotion) : ''
    return core + promo + suffix
  }
  const rivals = legalMoves(pos).filter(
    (other) =>
      other.from !== move.from &&
      other.piece === move.piece &&
      other.to === move.to &&
      other.promotion === move.promotion,
  )
  let disambiguation = ''
  if (rivals.length > 0) {
    const file = fileOf(move.from)
    const rank = rankOf(move.from)
    const fileClash = rivals.some((other) => fileOf(other.from) === file)
    const rankClash = rivals.some((other) => rankOf(other.from) === rank)
    if (!fileClash) disambiguation = String.fromCharCode(97 + file)
    else if (!rankClash) disambiguation = String(rank + 1)
    else disambiguation = `${String.fromCharCode(97 + file)}${rank + 1}`
  }
  const capture = move.captured || move.enPassant ? 'x' : ''
  return `${mark(move.piece)}${disambiguation}${capture}${squareName(move.to)}${suffix}`
}

export function transcript(pos: Position, moves: Move[]): string[] {
  const lines: string[] = []
  let current = pos
  for (const move of moves) {
    lines.push(formatMove(current, move))
    current = applyMove(current, move)
  }
  return lines
}
