import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { rankOf } from '../game/board.ts'
import { ARMY_BUDGET, PIECE_COST, STOCK, armyCost, validRank } from '../game/setup.ts'
import type { Color, Piece, PieceType } from '../game/types.ts'
import { useI18n } from '../I18n.tsx'
import { Board } from './Board.tsx'
import { PieceView } from './Piece.tsx'

const classic: PieceType[] = ['k', 'q', 'r', 'b', 'n', 'p']

type Props = {
  side: Color
  opponent: PieceType[] | null
  title: string
  onReady: (rank: PieceType[]) => void
  children: ReactNode
}

export function setupBoard(white: PieceType[] | null, black: PieceType[] | null) {
  const board = Array<Piece | null>(64).fill(null)
  for (const color of ['w', 'b'] as const) {
    const row = color === 'w' ? white : black
    if (!row) continue
    row.forEach((type, file) => {
      board[(color === 'w' ? 0 : 56) + file] = { type, color }
      board[(color === 'w' ? 8 : 48) + file] = { type: 'p', color }
    })
  }
  return board
}

export function Setup({ side, opponent, title, onReady, children }: Props) {
  const { t } = useI18n()
  const back = side === 'w' ? 0 : 7
  const pawns = side === 'w' ? 1 : 6
  const [board, setBoard] = useState(() => setupBoard(side === 'b' ? opponent : null, side === 'w' ? opponent : null))
  const [choice, select] = useState<PieceType | null>(null)
  const [selected, pick] = useState<number | null>(null)
  const [ghost, setGhost] = useState<{ type: PieceType; x: number; y: number } | null>(null)
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const remaining = { ...STOCK }
  const owned: PieceType[] = []
  for (const piece of board) {
    if (piece?.color === side) {
      remaining[piece.type]--
      owned.push(piece.type)
    }
  }
  const spent = armyCost(owned)
  const row = board.slice(back * 8, back * 8 + 8).flatMap((piece) => (piece ? [piece.type] : []))
  const ready = validRank(row) && remaining.p === 0
  const zone = choice === 'p' ? pawns : back

  function clear() {
    pick(null)
    select(null)
  }

  function place(type: PieceType, sq: number) {
    if (rankOf(sq) !== (type === 'p' ? pawns : back) || !remaining[type]) return
    const next = board.slice()
    next[sq] = { type, color: side }
    const types: PieceType[] = []
    for (const piece of next) {
      if (piece?.color === side) types.push(piece.type)
    }
    if (armyCost(types) > ARMY_BUDGET) return
    setBoard(next)
    clear()
  }

  function swap(from: number, to: number) {
    if (rankOf(from) !== rankOf(to)) return
    const next = board.slice()
    next[from] = board[to]
    next[to] = board[from]
    setBoard(next)
    clear()
  }

  function click(sq: number) {
    if (choice) return place(choice, sq)
    if ((rankOf(sq) === pawns && board[sq]) || selected === sq) {
      setBoard(board.map((piece, i) => i === sq ? null : piece))
      clear()
    } else if (rankOf(sq) === back) {
      if (selected !== null) swap(selected, sq)
      else if (board[sq]) pick(sq)
    }
  }

  function card(type: PieceType, desc?: string) {
    return (
      <button key={type} type="button" className={desc ? 'reserve-piece wide' : 'reserve-piece'} disabled={!remaining[type]}
        aria-pressed={choice === type}
        onClick={event => {
          if (!event.detail || !drag.current?.moved) {
            pick(null)
            select(choice === type ? null : type)
          }
        }}
        onPointerDown={event => {
          if (event.button !== 0 || !event.isPrimary) return
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
        }}
        onPointerMove={event => {
          const start = drag.current
          if (!start || start.id !== event.pointerId || !event.currentTarget.hasPointerCapture(start.id)) return
          const { clientX: x, clientY: y } = event
          if (!start.moved && Math.hypot(x - start.x, y - start.y) < 5) return
          start.moved = true
          select(type)
          pick(null)
          setGhost({ type, x, y })
        }}
        onPointerUp={event => {
          if (drag.current?.id !== event.pointerId || !drag.current.moved) return
          setGhost(null)
          const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-sq]')
          if (cell) place(type, Number(cell.dataset.sq))
        }}
        onPointerCancel={() => { drag.current = null; setGhost(null); clear() }}
      >
        <div className="reserve-piece-head">
          <PieceView piece={{ type, color: side }} />
        <span>{t.names[type]}{STOCK[type] > 1 && <small> ×{remaining[type]}</small>}</span>
        <b>{PIECE_COST[type]}</b>
        </div>
        {desc && <p className="reserve-piece-desc">{desc}</p>}
      </button>
    )
  }

  return (
    <main className="shell">
      <div className="game arranging">
        <div className="board-wrap">
          <Board board={board} selected={selected} lastFrom={null} lastTo={null} checkSq={null}
            hints={new Map()} zoneRank={zone} turn={null} locked={false} promo={null} flipped={side === 'b'}
            onSquare={click} onPick={sq => pick(sq)} onDrop={swap} onPromo={() => {}} />
        </div>
        <div className="side">
          <aside className="panel">
            <p className="eyebrow">{title}</p>
            <h2 className="status">{side === 'w' ? t.setupWhite : t.setupBlack}</h2>
            <p className="note">{t.setupHint}</p>
            <div className="reserve-heading">
              <strong>{t.classic}</strong>
              <span className={spent === ARMY_BUDGET ? 'budget-ok' : 'budget'}>{spent}/{ARMY_BUDGET}</span>
            </div>
            <div className="reserve-grid">{classic.map((type) => card(type))}</div>
            <button className="fill-pawns" type="button" disabled={!remaining.p} onClick={() => {
              const next = board.map((piece, sq) => rankOf(sq) === pawns ? { type: 'p' as const, color: side } : piece)
              const types: PieceType[] = []
              for (const piece of next) {
                if (piece?.color === side) types.push(piece.type)
              }
              if (armyCost(types) > ARMY_BUDGET) return
              setBoard(next)
              clear()
            }}>{t.fillPawns}</button>
            <strong className="reserve-heading">{t.special}</strong>
            <div className="reserve-special">
              {card('d', t.pieceDesc.d)}
              {card('s', t.pieceDesc.s)}
            </div>
            <div className="stack">
              <button className="btn primary" type="button" disabled={!ready} onClick={() => onReady(row)}>{t.ready}</button>
              {children}
            </div>
          </aside>
        </div>
      </div>
      {ghost && createPortal(
        <div className="drag-ghost" style={{ left: ghost.x, top: ghost.y, width: 60, height: 60 }}>
          <PieceView piece={{ type: ghost.type, color: side }} />
        </div>, document.body)}
    </main>
  )
}
