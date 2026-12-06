import type { Piece, PieceType } from '../game/types.ts'

const GLYPH: Record<PieceType, string> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
}

export function PieceView({ piece }: { piece: Piece }) {
  return (
    <span className={`piece ${piece.color}`} aria-hidden="true">
      {GLYPH[piece.type]}
    </span>
  )
}

const NAMES: Record<Piece['type'], [string, string]> = {
  k: ['белый король', 'чёрный король'],
  q: ['белый ферзь', 'чёрный ферзь'],
  r: ['белая ладья', 'чёрная ладья'],
  b: ['белый слон', 'чёрный слон'],
  n: ['белый конь', 'чёрный конь'],
  p: ['белая пешка', 'чёрная пешка'],
}

export function pieceName(piece: Piece): string {
  return NAMES[piece.type][piece.color === 'w' ? 0 : 1]
}
