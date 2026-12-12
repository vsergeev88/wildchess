import type { Messages } from '../i18n.ts'
import type { Piece, PieceType } from '../game/types.ts'

const GLYPH: Record<PieceType, string> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
  d: '☠︎',
  s: '⛨',
}

export function PieceView({ piece }: { piece: Piece }) {
  return (
    <span className={`piece ${piece.color}`} aria-hidden="true">
      {GLYPH[piece.type]}
    </span>
  )
}

export function pieceName(piece: Piece, names: Messages['pieces']): string {
  return names[piece.type][piece.color === 'w' ? 0 : 1]
}
