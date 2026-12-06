import { useRef, useState } from 'react'
import type { Color, Piece, PieceType, Square } from '../game/types.ts'
import { fileOf, rankOf, squareName } from '../game/board.ts'
import { useI18n } from '../I18n.tsx'
import { PieceView, pieceName } from './Piece.tsx'

export type Hint = 'quiet' | 'enemy' | 'own'

type Props = {
  board: (Piece | null)[]
  selected: Square | null
  lastFrom: Square | null
  lastTo: Square | null
  checkSq: Square | null
  hints: Map<Square, Hint>
  zoneRank: number | null
  turn: Color | null
  locked: boolean
  promo: { sq: Square; color: Piece['color'] } | null
  flipped: boolean
  onSquare: (sq: Square) => void
  onPick: (sq: Square) => void
  onDrop: (from: Square, to: Square) => void
  onPromo: (type: PieceType) => void
}

type Ghost = { x: number; y: number; piece: Piece; size: number }

type Drag = {
  pointerId: number
  from: Square
  x: number
  y: number
  moved: boolean
  size: number
}

export function Board({
  board,
  selected,
  lastFrom,
  lastTo,
  checkSq,
  hints,
  zoneRank,
  turn,
  locked,
  promo,
  flipped,
  onSquare,
  onPick,
  onDrop,
  onPromo,
}: Props) {
  const { t } = useI18n()
  const drag = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const [ghost, setGhost] = useState<Ghost | null>(null)
  const [hover, setHover] = useState<Square | null>(null)
  const [fromSq, setFromSq] = useState<Square | null>(null)

  function canDrag(sq: Square): boolean {
    if (locked || promo) return false
    const piece = board[sq]
    if (!piece) return false
    if (zoneRank !== null) return rankOf(sq) === zoneRank
    return turn !== null && piece.color === turn
  }

  function squareAt(x: number, y: number): Square | null {
    const node = document.elementFromPoint(x, y)?.closest('[data-sq]')
    if (!(node instanceof HTMLElement) || node.dataset.sq === undefined) return null
    return Number(node.dataset.sq)
  }

  function endDrag(x: number, y: number) {
    const current = drag.current
    if (!current) return
    drag.current = null
    const moved = current.moved
    setGhost(null)
    setHover(null)
    setFromSq(null)
    if (!moved) return
    suppressClick.current = true
    const blockClick = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
      window.removeEventListener('click', blockClick, true)
    }
    window.addEventListener('click', blockClick, true)
    const to = squareAt(x, y)
    if (to === null || to === current.from) return
    if (zoneRank !== null && rankOf(to) !== zoneRank) return
    onDrop(current.from, to)
  }

  const squares = []
  const rankLabels: number[] = []
  for (let rank = flipped ? 0 : 7; flipped ? rank < 8 : rank >= 0; rank += flipped ? 1 : -1) {
    rankLabels.push(rank + 1)
    for (let file = flipped ? 7 : 0; flipped ? file >= 0 : file < 8; file += flipped ? -1 : 1) {
      const sq = rank * 8 + file
      const dark = (file + rank) % 2 === 0
      const piece = board[sq]
      const last = sq === lastFrom || sq === lastTo
      const check = sq === checkSq
      const legalHover = hover === sq && fromSq !== null && sq !== fromSq && (zoneRank !== null ? rankOf(sq) === zoneRank : hints.has(sq))
      squares.push(
        <button
          key={sq}
          type="button"
          data-sq={sq}
          className={[
            'sq',
            dark ? 'dark' : 'light',
            last ? 'last' : '',
            check ? 'check' : '',
            canDrag(sq) ? 'draggable' : '',
            selected === sq ? 'sel' : '',
            zoneRank === rank ? 'zone' : '',
            zoneRank !== null && rank !== zoneRank ? 'dim' : '',
            fromSq === sq ? 'lift' : '',
            legalHover ? 'over' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={() => {
            if (suppressClick.current) {
              suppressClick.current = false
              return
            }
            onSquare(sq)
          }}
          onPointerDown={(event) => {
            if (event.button !== 0 || !canDrag(sq)) return
            const bounds = event.currentTarget.closest('.board')?.getBoundingClientRect()
            const size = bounds ? bounds.width / 8 : 48
            drag.current = { pointerId: event.pointerId, from: sq, x: event.clientX, y: event.clientY, moved: false, size }
            if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            const current = drag.current
            if (!current || event.pointerId !== current.pointerId) return
            const dx = event.clientX - current.x
            const dy = event.clientY - current.y
            if (!current.moved && dx * dx + dy * dy < 36) return
            if (!current.moved) {
              current.moved = true
              onPick(current.from)
              setFromSq(current.from)
            }
            const lifted = board[current.from]
            if (lifted) setGhost({ x: event.clientX, y: event.clientY, piece: lifted, size: current.size })
            setHover(squareAt(event.clientX, event.clientY))
          }}
          onPointerUp={(event) => {
            if (!drag.current || event.pointerId !== drag.current.pointerId) return
            endDrag(event.clientX, event.clientY)
          }}
          onPointerCancel={() => {
            drag.current = null
            setGhost(null)
            setHover(null)
            setFromSq(null)
          }}
          aria-label={piece ? `${squareName(sq)}, ${pieceName(piece, t.pieces)}` : squareName(sq)}
        >
          {piece && <PieceView piece={piece} />}
          {hints.get(sq) && <i className={`hint ${hints.get(sq)}`} />}
        </button>,
      )
    }
  }
  const fileLabels: string[] = []
  for (let file = flipped ? 7 : 0; flipped ? file >= 0 : file < 8; file += flipped ? -1 : 1) {
    fileLabels.push('abcdefgh'[file]!)
  }
  const promoFile = promo ? (flipped ? 7 - fileOf(promo.sq) : fileOf(promo.sq)) : 0
  const promoAtTop = promo !== null && rankOf(promo.sq) === (flipped ? 0 : 7)
  return (
    <>
      <div className="board-frame">
      <div className="rank-col" aria-hidden="true">
        {rankLabels.map((label) => <span key={label}>{label}</span>)}
      </div>
      <div className={locked ? 'board locked' : 'board'}>
        {squares}
        {promo && (
          <div
            className={promoAtTop ? 'promo' : 'promo rev'}
            style={{ left: `${promoFile * 12.5}%` }}
          >
            {(['q', 'r', 'b', 'n'] as PieceType[]).map((type) => (
              <button key={type} type="button" onClick={() => onPromo(type)} aria-label={pieceName({ color: promo.color, type }, t.pieces)}>
                <PieceView piece={{ color: promo.color, type }} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="file-row" aria-hidden="true">
        {fileLabels.map((label) => <span key={label}>{label}</span>)}
      </div>
      </div>
      {ghost && (
        <div className="drag-ghost" style={{ left: ghost.x, top: ghost.y, width: ghost.size, height: ghost.size }}>
          <PieceView piece={ghost.piece} />
        </div>
      )}
    </>
  )
}
