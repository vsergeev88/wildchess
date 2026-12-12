export type Color = 'w' | 'b'

export type PieceType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p' | 'd' | 's'

export type Piece = {
  color: Color
  type: PieceType
}

export type Square = number

export type Move = {
  from: Square
  to: Square
  piece: PieceType
  captured: Piece | null
  promotion: PieceType | null
  enPassant: boolean
}

export type Position = {
  board: (Piece | null)[]
  turn: Color
  ep: Square | null
  halfmove: number
}

export type GameResult =
  | { type: 'death'; winner: Color }
  | { type: 'mate'; winner: Color }
  | { type: 'stalemate' }
  | { type: 'repetition' }
  | { type: 'fifty' }
  | { type: 'dead' }
  | { type: 'resign'; winner: Color }
  | { type: 'agreement' }

export type Match = {
  pos: Position
  moves: Move[]
  rep: Map<string, number>
  result: GameResult | null
}

export const CLASSICAL: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r']
