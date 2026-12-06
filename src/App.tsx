import { useEffect, useReducer, useState } from 'react'
import { chooseMove } from './game/ai.ts'
import { findKing, inCheck, legalMoves } from './game/board.ts'
import { playMove, replay, startMatch } from './game/match.ts'
import { formatMove } from './game/notation.ts'
import { pickComputerRank } from './game/setup.ts'
import { CLASSICAL, type Color, type Match, type Move, type PieceType } from './game/types.ts'
import { resultText, type Messages } from './i18n.ts'
import { useI18n } from './I18n.tsx'
import { go } from './route.ts'
import { Board, type Hint } from './ui/Board.tsx'
import { FocusToggle } from './ui/FocusToggle.tsx'

type Mode = 'ai' | 'hotseat'

type SetupState = {
  kind: 'setup'
  mode: Mode
  human: Color | null
  white: PieceType[]
  black: PieceType[]
  side: Color
  sel: number | null
}

type GameState = {
  kind: 'game'
  mode: Mode
  human: Color | null
  white: PieceType[]
  black: PieceType[]
  match: Match
  sel: number | null
  promo: number | null
  drawOffer: Color | null
  thinking: boolean
  resign: boolean
  view: number
}

type State = { kind: 'home' } | { kind: 'color' } | { kind: 'net' } | SetupState | GameState

type Action =
  | { type: 'ai' }
  | { type: 'net' }
  | { type: 'hotseat' }
  | { type: 'color'; color: Color }
  | { type: 'back' }
  | { type: 'setup'; file: number }
  | { type: 'ready' }
  | { type: 'square'; sq: number }
  | { type: 'pick'; sq: number }
  | { type: 'drop'; from: number; to: number }
  | { type: 'promo'; piece: PieceType }
  | { type: 'resign-ask' }
  | { type: 'resign-no' }
  | { type: 'resign-yes' }
  | { type: 'offer' }
  | { type: 'accept' }
  | { type: 'decline' }
  | { type: 'undo' }
  | { type: 'view'; delta: number }
  | { type: 'ai-move'; move: Move; stamp: number }
  | { type: 'home' }

function setupOf(mode: Mode, human: Color | null): SetupState {
  return {
    kind: 'setup',
    mode,
    human,
    white: [...CLASSICAL],
    black: [...CLASSICAL],
    side: mode === 'ai' ? human! : 'w',
    sel: null,
  }
}

function commit(state: GameState, move: Move): GameState {
  let drawOffer = state.drawOffer
  if (drawOffer && state.match.pos.turn !== drawOffer) drawOffer = null
  const follow = state.view === state.match.moves.length
  const match = playMove(state.match, move)
  const thinking = state.mode === 'ai' && match.result === null && match.pos.turn !== state.human
  return {
    ...state,
    match,
    sel: null,
    promo: null,
    drawOffer,
    thinking,
    resign: false,
    view: follow ? match.moves.length : state.view,
  }
}

function lastHumanPly(state: GameState): number {
  if (state.human === null) return -1
  for (let i = state.match.moves.length - 1; i >= 0; i--) {
    const by: Color = i % 2 === 0 ? 'w' : 'b'
    if (by === state.human) return i
  }
  return -1
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'home':
    case 'back':
      return { kind: 'home' }
    case 'ai':
      return { kind: 'color' }
    case 'net':
      return { kind: 'net' }
    case 'hotseat':
      return setupOf('hotseat', null)
    case 'color':
      return setupOf('ai', action.color)
    case 'setup': {
      if (state.kind !== 'setup') return state
      if (state.sel === null) return { ...state, sel: action.file }
      if (state.sel === action.file) return { ...state, sel: null }
      const key = state.side === 'w' ? 'white' : 'black'
      const rank = state[key].slice()
      const held = rank[state.sel]
      rank[state.sel] = rank[action.file]
      rank[action.file] = held
      return { ...state, [key]: rank, sel: null }
    }
    case 'ready': {
      if (state.kind !== 'setup') return state
      if (state.mode === 'hotseat' && state.side === 'w') return { ...state, side: 'b', sel: null }
      const white = state.mode === 'ai' && state.human === 'b' ? pickComputerRank() : state.white
      const black = state.mode === 'ai' && state.human === 'w' ? pickComputerRank() : state.black
      const match = startMatch(white, black)
      const thinking = state.mode === 'ai' && match.pos.turn !== state.human
      return {
        kind: 'game',
        mode: state.mode,
        human: state.human,
        white,
        black,
        match,
        sel: null,
        promo: null,
        drawOffer: null,
        thinking,
        resign: false,
        view: 0,
      }
    }
    case 'square': {
      if (state.kind !== 'game') return state
      if (state.view !== state.match.moves.length) return state
      if (state.thinking || state.match.result || state.resign || state.promo !== null) return state
      if (state.mode === 'ai' && state.match.pos.turn !== state.human) return state
      const hits = state.sel === null
        ? []
        : legalMoves(state.match.pos).filter((move) => move.from === state.sel && move.to === action.sq)
      if (hits.length > 0) {
        if (hits[0].promotion) return { ...state, promo: action.sq }
        return commit(state, hits[0])
      }
      const piece = state.match.pos.board[action.sq]
      if (piece && piece.color === state.match.pos.turn) {
        return { ...state, sel: state.sel === action.sq ? null : action.sq }
      }
      return { ...state, sel: null }
    }
    case 'pick': {
      if (state.kind === 'setup') {
        const rank = state.side === 'w' ? 0 : 7
        if (Math.floor(action.sq / 8) !== rank) return state
        return { ...state, sel: action.sq % 8 }
      }
      if (state.kind !== 'game') return state
      if (state.view !== state.match.moves.length) return state
      if (state.thinking || state.match.result || state.resign || state.promo !== null) return state
      if (state.mode === 'ai' && state.match.pos.turn !== state.human) return state
      const picked = state.match.pos.board[action.sq]
      if (!picked || picked.color !== state.match.pos.turn) return state
      return { ...state, sel: action.sq }
    }
    case 'drop': {
      if (state.kind === 'setup') {
        const rank = state.side === 'w' ? 0 : 7
        if (Math.floor(action.from / 8) !== rank || Math.floor(action.to / 8) !== rank) return state
        const source = action.from % 8
        const target = action.to % 8
        if (source === target) return state
        const key = state.side === 'w' ? 'white' : 'black'
        const row = state[key].slice()
        const held = row[source]
        row[source] = row[target]
        row[target] = held
        return { ...state, [key]: row, sel: null }
      }
      if (state.kind !== 'game') return state
      if (state.view !== state.match.moves.length) return state
      if (state.thinking || state.match.result || state.resign || state.promo !== null) return state
      if (state.mode === 'ai' && state.match.pos.turn !== state.human) return state
      const hits = legalMoves(state.match.pos).filter((move) => move.from === action.from && move.to === action.to)
      if (hits.length === 0) return { ...state, sel: action.from }
      if (hits[0].promotion) return { ...state, sel: action.from, promo: action.to }
      return commit({ ...state, sel: action.from }, hits[0])
    }
    case 'promo': {
      if (state.kind !== 'game' || state.view !== state.match.moves.length || state.sel === null || state.promo === null) return state
      const move = legalMoves(state.match.pos).find(
        (item) => item.from === state.sel && item.to === state.promo && item.promotion === action.piece,
      )
      if (!move) return state
      return commit(state, move)
    }
    case 'resign-ask':
      if (state.kind !== 'game' || state.match.result || state.thinking) return state
      return { ...state, resign: true, sel: null, promo: null }
    case 'resign-no':
      if (state.kind !== 'game') return state
      return { ...state, resign: false }
    case 'resign-yes': {
      if (state.kind !== 'game' || state.match.result) return state
      const winner: Color = state.match.pos.turn === 'w' ? 'b' : 'w'
      return {
        ...state,
        resign: false,
        thinking: false,
        match: { ...state.match, result: { type: 'resign', winner } },
      }
    }
    case 'offer':
      if (state.kind !== 'game' || state.mode !== 'hotseat' || state.drawOffer || state.match.result) return state
      return { ...state, drawOffer: state.match.pos.turn }
    case 'accept':
      if (state.kind !== 'game' || state.match.result) return state
      return {
        ...state,
        drawOffer: null,
        sel: null,
        promo: null,
        match: { ...state.match, result: { type: 'agreement' } },
      }
    case 'decline':
      if (state.kind !== 'game') return state
      return { ...state, drawOffer: null }
    case 'undo': {
      if (state.kind !== 'game' || state.mode !== 'ai' || state.match.result || state.thinking) return state
      const cut = lastHumanPly(state)
      if (cut < 0) return state
      const match = replay(state.white, state.black, state.match.moves.slice(0, cut))
      return {
        ...state,
        match,
        sel: null,
        promo: null,
        drawOffer: null,
        thinking: false,
        resign: false,
        view: Math.min(state.view, match.moves.length),
      }
    }
    case 'view': {
      if (state.kind !== 'game') return state
      const view = Math.max(0, Math.min(state.match.moves.length, state.view + action.delta))
      if (view === state.view) return state
      return { ...state, view, sel: null, promo: null }
    }
    case 'ai-move':
      if (state.kind !== 'game' || !state.thinking || state.match.moves.length !== action.stamp) return state
      return commit(state, action.move)
    default:
      return state
  }
}

function notation(white: PieceType[], black: PieceType[], moves: Move[], letters: Messages['letters']): string[] {
  let match = startMatch(white, black)
  const lines: string[] = []
  for (const move of moves) {
    lines.push(formatMove(match.pos, move, letters))
    match = playMove(match, move)
  }
  return lines
}

export default function App() {
  const { t } = useI18n()
  const [state, dispatch] = useReducer(reducer, { kind: 'home' })
  const [joinCode, setJoinCode] = useState('')
  const [netError, setNetError] = useState(false)
  const [bare, setBare] = useState(false)
  const boardScreen = state.kind === 'setup' || state.kind === 'game'

  useEffect(() => {
    document.documentElement.classList.toggle('bare', bare && boardScreen)
    return () => document.documentElement.classList.remove('bare')
  }, [bare, boardScreen])

  useEffect(() => {
    if (state.kind !== 'game' || !state.thinking) return
    const stamp = state.match.moves.length
    const pos = state.match.pos
    const rep = state.match.rep
    let alive = true
    const id = window.setTimeout(() => {
      if (!alive) return
      const move = chooseMove(pos, rep)
      if (move) dispatch({ type: 'ai-move', move, stamp })
    }, 40)
    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [state])

  if (state.kind === 'home') {
    return (
      <main className="home">
        <section className="card home-card">
          <div className="home-layout">
            <div className="home-play">
              <h1 className="title">{t.title}</h1>
              <div className="actions">
                <button className="btn primary" type="button" onClick={() => dispatch({ type: 'ai' })}>
                  {t.vsComputer}
                </button>
                <button className="btn" type="button" onClick={() => dispatch({ type: 'hotseat' })}>
                  {t.hotseat}
                </button>
                <button className="btn" type="button" onClick={() => dispatch({ type: 'net' })}>
                  {t.online}
                </button>
              </div>
              <form
                className="join"
                onSubmit={(event) => {
                  event.preventDefault()
                  const code = joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '')
                  if (code.length === 6) go(`/room/${code}`)
                }}
              >
                <input
                  className="code"
                  value={joinCode}
                  maxLength={6}
                  autoCapitalize="characters"
                  placeholder={t.roomCode}
                  aria-label={t.roomCode}
                  onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                />
                <button className="btn" type="submit">{t.enter}</button>
              </form>
            </div>
            <aside className="home-about">
              <p className="lead">{t.lead}</p>
              <ul className="rules">
                <li>{t.ruleRank}</li>
                <li>{t.ruleOwn}</li>
                <li>{t.ruleCastle}</li>
              </ul>
            </aside>
          </div>
        </section>
      </main>
    )
  }

  if (state.kind === 'net') {
    const choose = (choice: 'w' | 'b' | 'random') => {
      setNetError(false)
      void fetch('/api/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ choice }),
      }).then(async (res) => {
        if (!res.ok) throw new Error('create')
        const body = (await res.json()) as { code: string; secret: string }
        localStorage.setItem(`wildchess-seat:${body.code}`, body.secret)
        go(`/room/${body.code}`)
      }).catch(() => setNetError(true))
    }
    return (
      <main className="home">
        <section className="card">
          <h1>{t.who}</h1>
          <p className="lead">{t.netLead}</p>
          {netError && <p className="note">{t.createFail}</p>}
          <div className="actions">
            <button className="btn primary" type="button" onClick={() => choose('w')}>{t.white}</button>
            <button className="btn" type="button" onClick={() => choose('b')}>{t.black}</button>
            <button className="btn" type="button" onClick={() => choose('random')}>{t.random}</button>
            <button className="btn ghost" type="button" onClick={() => dispatch({ type: 'back' })}>{t.back}</button>
          </div>
        </section>
      </main>
    )
  }

  if (state.kind === 'color') {
    return (
      <main className="home">
        <section className="card">
          <h1>{t.who}</h1>
          <p className="lead">{t.colorLead}</p>
          <div className="actions">
            <button className="btn primary" type="button" onClick={() => dispatch({ type: 'color', color: 'w' })}>
              {t.white}
            </button>
            <button className="btn" type="button" onClick={() => dispatch({ type: 'color', color: 'b' })}>
              {t.black}
            </button>
            <button className="btn ghost" type="button" onClick={() => dispatch({ type: 'back' })}>
              {t.back}
            </button>
          </div>
        </section>
      </main>
    )
  }

  const past = state.kind === 'game' && state.view < state.match.moves.length
    ? replay(state.white, state.black, state.match.moves.slice(0, state.view))
    : null
  const live = state.kind === 'game' ? (past ? past.pos : state.match.pos) : null
  const board = state.kind === 'setup' ? startMatch(state.white, state.black).pos.board : live!.board
  const selected = state.kind === 'setup'
    ? state.sel === null
      ? null
      : state.side === 'w'
        ? state.sel
        : 56 + state.sel
    : state.sel
  const last = state.kind === 'game' && state.view > 0 ? state.match.moves[state.view - 1] : undefined
  const checkSq = live && inCheck(live, live.turn) ? findKing(live.board, live.turn) : null
  const hints = new Map<number, Hint>()
  if (state.kind === 'game' && past === null && state.sel !== null && state.match.result === null) {
    for (const move of legalMoves(state.match.pos)) {
      if (move.from !== state.sel || hints.has(move.to)) continue
      const enemy = move.enPassant || (move.captured !== null && move.captured.color !== state.match.pos.turn)
      hints.set(move.to, move.captured || move.enPassant ? (enemy ? 'enemy' : 'own') : 'quiet')
    }
  }
  const lines = state.kind === 'game' ? notation(state.white, state.black, state.match.moves, t.letters) : []
  const browsing = past !== null
  const status = state.kind === 'setup'
    ? state.side === 'w'
      ? t.setupWhite
      : t.setupBlack
    : browsing
      ? state.view === 0
        ? t.startPos
        : lines[state.view - 1]
      : state.thinking
        ? t.thinking
        : state.match.result
          ? resultText(state.match.result, t)
          : state.match.pos.turn === 'w'
            ? t.turnWhite
            : t.turnBlack
  const rows = []
  for (let i = 0; i < lines.length; i += 2) {
    rows.push({ n: i / 2 + 1, w: lines[i], b: lines[i + 1] ?? '' })
  }
  const locked = state.kind === 'game' && (browsing || state.thinking || state.match.result !== null || state.resign)
  const yourTurn = state.kind === 'game' && !browsing && !state.thinking && state.match.result === null && (state.mode === 'hotseat' || state.match.pos.turn === state.human)
  const answering = state.kind === 'game' && state.drawOffer !== null && state.drawOffer !== state.match.pos.turn

  const setup = state.kind === 'setup'
  const gameClass = ['game', bare ? 'bare' : '', bare && setup ? 'bare-setup' : ''].filter(Boolean).join(' ')

  return (
    <main className="shell">
      <div className={gameClass}>
        <div className="board-wrap">
          <Board
            board={board}
            selected={selected}
            lastFrom={last ? last.from : null}
            lastTo={last ? last.to : null}
            checkSq={checkSq === -1 ? null : checkSq}
            hints={hints}
            zoneRank={state.kind === 'setup' ? (state.side === 'w' ? 0 : 7) : null}
            locked={locked}
            promo={
              state.kind === 'game' && past === null && state.promo !== null
                ? { sq: state.promo, color: state.match.pos.turn }
                : null
            }
            turn={state.kind === 'game' && past === null ? state.match.pos.turn : null}
            flipped={state.mode === 'ai' && state.human === 'b'}
            onSquare={(sq) => {
              if (state.kind === 'setup') {
                const rank = state.side === 'w' ? 0 : 7
                if (Math.floor(sq / 8) !== rank) return
                dispatch({ type: 'setup', file: sq % 8 })
                return
              }
              dispatch({ type: 'square', sq })
            }}
            onPick={(sq) => dispatch({ type: 'pick', sq })}
            onDrop={(from, to) => dispatch({ type: 'drop', from, to })}
            onPromo={(piece) => dispatch({ type: 'promo', piece })}
          />
        </div>
        {bare && (
          <div className="bare-tools">
            {setup && (
              <button className="btn primary bare-ready" type="button" onClick={() => dispatch({ type: 'ready' })}>
                {t.ready}
              </button>
            )}
            <FocusToggle bare onToggle={() => setBare(false)} />
          </div>
        )}
        {!bare && <div className="side">
        <aside className="panel">
          <div className="panel-head">
            <p className="eyebrow">{state.mode === 'ai' ? t.modeAi : t.modeHotseat}</p>
            <div className="panel-tools">
              <FocusToggle bare={false} onToggle={() => setBare(true)} />
            </div>
          </div>
          <h2 className="status">{status}</h2>
          {state.mode === 'ai' && state.human && (
            <p className="note">{state.human === 'w' ? t.youWhite : t.youBlack}</p>
          )}
          {state.kind === 'setup' && (
            <p className="note">{t.setupHint}</p>
          )}
          {state.kind === 'game' && state.drawOffer && (
            <p className="note">{t.drawNote}</p>
          )}
          {browsing && <p className="note">{t.browseNote}</p>}
          {state.kind === 'game' && (
            <div className="moves" aria-label={t.moves}>
              {rows.length === 0 && <p className="note">{t.noMoves}</p>}
              {rows.map((row) => (
                <div className="move-row" key={row.n}>
                  <span className="move-no">{row.n}</span>
                  <span className={state.view === row.n * 2 - 1 ? 'on' : ''}>{row.w}</span>
                  <span className={state.view === row.n * 2 ? 'on' : ''}>{row.b}</span>
                </div>
              ))}
            </div>
          )}
          <div className="stack">
            {state.kind === 'setup' && (
              <>
                <button className="btn primary" type="button" onClick={() => dispatch({ type: 'ready' })}>
                  {t.ready}
                </button>
                <button className="btn ghost" type="button" onClick={() => dispatch({ type: 'back' })}>
                  {t.back}
                </button>
              </>
            )}
            {state.kind === 'game' && state.match.result && (
              <button className="btn primary" type="button" onClick={() => dispatch({ type: 'home' })}>
                {t.toStart}
              </button>
            )}
            {state.kind === 'game' && state.resign && (
              <>
                <p className="note">{t.resignAsk}</p>
                <button className="btn danger" type="button" onClick={() => dispatch({ type: 'resign-yes' })}>
                  {t.yes}
                </button>
                <button className="btn ghost" type="button" onClick={() => dispatch({ type: 'resign-no' })}>
                  {t.no}
                </button>
              </>
            )}
            {yourTurn && !state.resign && (
              <button className="btn danger" type="button" onClick={() => dispatch({ type: 'resign-ask' })}>
                {t.resign}
              </button>
            )}
            {yourTurn && !state.resign && state.mode === 'hotseat' && !answering && state.drawOffer === null && (
              <button className="btn" type="button" onClick={() => dispatch({ type: 'offer' })}>
                {t.draw}
              </button>
            )}
            {state.kind === 'game' && answering && yourTurn && (
              <>
                <button className="btn primary" type="button" onClick={() => dispatch({ type: 'accept' })}>
                  {t.acceptDraw}
                </button>
                <button className="btn ghost" type="button" onClick={() => dispatch({ type: 'decline' })}>
                  {t.decline}
                </button>
              </>
            )}
            {state.kind === 'game' && !browsing && state.mode === 'ai' && state.match.result === null && !state.thinking && lastHumanPly(state) >= 0 && (
              <button className="btn ghost" type="button" onClick={() => dispatch({ type: 'undo' })}>
                {t.undo}
              </button>
            )}
          </div>
        </aside>
        {state.kind === 'game' && (
          <div className="scrub">
            <button
              className="btn"
              type="button"
              aria-label={t.prev}
              disabled={state.view === 0}
              onClick={() => dispatch({ type: 'view', delta: -1 })}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15 4 L7 12 L15 20" />
              </svg>
            </button>
            <button
              className="btn"
              type="button"
              aria-label={t.next}
              disabled={state.view === state.match.moves.length}
              onClick={() => dispatch({ type: 'view', delta: 1 })}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 4 L17 12 L9 20" />
              </svg>
            </button>
          </div>
        )}
        </div>}
      </div>
    </main>
  )
}
