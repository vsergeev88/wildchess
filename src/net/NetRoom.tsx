import { useEffect, useRef, useState } from 'react'
import { findKing, inCheck, legalMoves } from '../game/board.ts'
import { playMove, replay, startMatch } from '../game/match.ts'
import { formatMove } from '../game/notation.ts'
import type { Piece, PieceType } from '../game/types.ts'
import { resultText } from '../i18n.ts'
import { useI18n } from '../I18n.tsx'
import { dropSeat, go, loadSeat, saveSeat } from '../route.ts'
import { Board, type Hint } from '../ui/Board.tsx'
import { FocusToggle } from '../ui/FocusToggle.tsx'
import type { SeatView } from '../../server/rooms.ts'

type Problem = 'missing' | 'full' | 'down'

function setupBoard(white: PieceType[] | null, black: PieceType[] | null): (Piece | null)[] {
  const board: (Piece | null)[] = Array.from({ length: 64 }, () => null)
  for (let file = 0; file < 8; file++) {
    if (white) board[file] = { color: 'w', type: white[file]! }
    board[8 + file] = { color: 'w', type: 'p' }
    board[48 + file] = { color: 'b', type: 'p' }
    if (black) board[56 + file] = { color: 'b', type: black[file]! }
  }
  return board
}

export function NetRoom({ code }: { code: string }) {
  const { t } = useI18n()
  const [state, setState] = useState<SeatView | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [ply, setPly] = useState(0)
  const [sel, setSel] = useState<number | null>(null)
  const [promo, setPromo] = useState<number | null>(null)
  const [askResign, setAskResign] = useState(false)
  const [bare, setBare] = useState(false)
  const onBoard = !problem && (state?.phase === 'setup' || state?.phase === 'play')
  const socketRef = useRef<WebSocket | null>(null)
  const atTipRef = useRef(true)
  const secretRef = useRef('')

  useEffect(() => {
    document.documentElement.classList.toggle('bare', bare && onBoard)
    return () => document.documentElement.classList.remove('bare')
  }, [bare, onBoard])

  useEffect(() => {
    let secret = loadSeat(code)
    if (!secret) {
      secret = crypto.randomUUID().replaceAll('-', '')
      saveSeat(code, secret)
    }
    secretRef.current = secret
    let cancelled = false
    let socket: WebSocket | null = null
    let timer = 0
    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(`${proto}//${location.host}/ws?code=${code}&secret=${encodeURIComponent(secret)}`)
      socketRef.current = socket
      socket.onmessage = (event) => {
        const message = JSON.parse(String(event.data)) as { type?: string; state?: SeatView }
        if (message.type === 'state' && message.state) setState(message.state)
      }
      socket.onclose = () => {
        if (!cancelled) timer = window.setTimeout(connect, 1000)
      }
    }
    void fetch(`/api/rooms/${code}/enter`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret }),
    }).then(async (res) => {
      if (cancelled) return
      if (res.status === 404) return setProblem('missing')
      if (res.status === 409) return setProblem('full')
      if (!res.ok) return setProblem('down')
      const body = (await res.json()) as { state: SeatView }
      setState(body.state)
      connect()
    }).catch(() => {
      if (!cancelled) setProblem('down')
    })
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      socket?.close()
    }
  }, [code])

  useEffect(() => {
    setSel(null)
    setPromo(null)
    setAskResign(false)
  }, [state?.phase, state?.setupTurn, state?.result?.type])

  const movesLen = state?.moves.length ?? 0
  useEffect(() => {
    if (atTipRef.current) setPly(movesLen)
  }, [movesLen])

  function send(message: object) {
    const socket = socketRef.current
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }

  if (problem) {
    const title = problem === 'full' ? t.roomFull : problem === 'missing' ? t.roomMissing : t.roomDown
    return (
      <main className="home">
        <section className="card">
          <h1>{title}</h1>
          <div className="actions">
            <button className="btn primary" type="button" onClick={() => go('/')}>{t.toStart}</button>
          </div>
        </section>
      </main>
    )
  }

  if (!state) {
    return (
      <main className="home">
        <section className="card">
          <h1>{t.entering}</h1>
        </section>
      </main>
    )
  }

  const room = state
  if (room.phase === 'waiting') {
    const link = `${location.origin}/room/${room.code}`
    return (
      <main className="home">
        <section className="card">
          <p className="eyebrow">{t.room}</p>
          <h1 className="room-code">{room.code}</h1>
          <p className="lead">
            {room.you === 'w' ? t.youWhite : room.you === 'b' ? t.youBlack : t.seatLater} {t.waiting}
          </p>
          <div className="actions">
            <button className="btn primary" type="button" onClick={() => void navigator.clipboard.writeText(link)}>
              {t.copyLink}
            </button>
            <button className="btn" type="button" onClick={() => void navigator.clipboard.writeText(room.code)}>
              {t.copyCode}
            </button>
            <button
              className="btn ghost"
              type="button"
              onClick={() => {
                void fetch(`/api/rooms/${code}/cancel`, {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ secret: secretRef.current }),
                }).finally(() => {
                  dropSeat(code)
                  go('/')
                })
              }}
            >
              {t.cancel}
            </button>
          </div>
        </section>
      </main>
    )
  }

  const you = room.you
  const atTip = ply === room.moves.length
  const browsing = room.phase === 'play' && !atTip
  const yourSetup = room.phase === 'setup' && room.setupTurn === you && !room.result
  const yourTurn = room.phase === 'play' && !room.result && room.turn === you && atTip
  const played = room.phase === 'play' && room.whiteRank && room.blackRank
    ? replay(room.whiteRank, room.blackRank, room.moves.slice(0, ply))
    : null
  const board = played ? played.pos.board : setupBoard(room.whiteRank, room.blackRank)
  const selected = sel === null ? null : yourSetup ? (you === 'w' ? sel : 56 + sel) : sel
  const last = ply > 0 ? room.moves[ply - 1] : undefined
  const shown = played?.pos ?? null
  const checkSq = shown && inCheck(shown, shown.turn) ? findKing(shown.board, shown.turn) : null
  const hints = new Map<number, Hint>()
  if (yourTurn && sel !== null && played) {
    for (const move of legalMoves(played.pos)) {
      if (move.from !== sel || hints.has(move.to)) continue
      const enemy = move.enPassant || (move.captured !== null && move.captured.color !== played.pos.turn)
      hints.set(move.to, move.captured || move.enPassant ? (enemy ? 'enemy' : 'own') : 'quiet')
    }
  }
  const notation = (() => {
    if (!room.whiteRank || !room.blackRank) return []
    let match = startMatch(room.whiteRank, room.blackRank)
    return room.moves.map((move) => {
      const text = formatMove(match.pos, move, t.letters)
      match = playMove(match, move)
      return text
    })
  })()
  const rows = []
  for (let i = 0; i < notation.length; i += 2) rows.push({ n: i / 2 + 1, w: notation[i] ?? '', b: notation[i + 1] ?? '' })
  const status = room.result
    ? resultText(room.result, t)
    : browsing
      ? ply === 0
        ? t.startPos
        : notation[ply - 1] ?? ''
      : room.phase === 'setup'
        ? room.setupTurn === 'w'
          ? t.setupWhite
          : t.setupBlack
        : room.turn === 'w'
          ? t.turnWhite
          : t.turnBlack
  const answering = room.drawOffer !== null && room.drawOffer !== you && yourTurn

  function onSquare(sq: number) {
    if (yourSetup && you && room.yourRank) {
      const rank = you === 'w' ? 0 : 7
      if (Math.floor(sq / 8) !== rank) return
      const file = sq % 8
      if (sel === null || sel === file) {
        setSel(sel === file ? null : file)
        return
      }
      const next = room.yourRank.slice()
      const held = next[sel]!
      next[sel] = next[file]!
      next[file] = held
      setSel(null)
      send({ type: 'rank', rank: next })
      return
    }
    if (!yourTurn || !played) return
    const hits = sel === null ? [] : legalMoves(played.pos).filter((move) => move.from === sel && move.to === sq)
    if (hits.length > 0) {
      if (hits[0]!.promotion) {
        setPromo(sq)
        return
      }
      send({ type: 'move', from: sel, to: sq, promotion: null })
      setSel(null)
      return
    }
    const piece = played.pos.board[sq]
    if (piece && piece.color === you) setSel(sel === sq ? null : sq)
    else setSel(null)
  }

  const gameClass = ['game', bare ? 'bare' : '', bare && yourSetup ? 'bare-setup' : ''].filter(Boolean).join(' ')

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
            zoneRank={yourSetup ? (you === 'w' ? 0 : 7) : null}
            locked={!yourSetup && !yourTurn}
            promo={promo !== null && you ? { sq: promo, color: you } : null}
            turn={yourTurn && you ? you : null}
            flipped={you === 'b'}
            onSquare={onSquare}
            onPick={(sq) => {
              if (yourSetup && you) {
                const rank = you === 'w' ? 0 : 7
                if (Math.floor(sq / 8) === rank) setSel(sq % 8)
                return
              }
              if (yourTurn) setSel(sq)
            }}
            onDrop={(from, to) => {
              if (yourSetup && you && room.yourRank) {
                const rank = you === 'w' ? 0 : 7
                if (Math.floor(from / 8) !== rank || Math.floor(to / 8) !== rank) return
                const source = from % 8
                const target = to % 8
                if (source === target) return
                const next = room.yourRank.slice()
                const held = next[source]!
                next[source] = next[target]!
                next[target] = held
                setSel(null)
                send({ type: 'rank', rank: next })
                return
              }
              if (!yourTurn || !played) return
              const hits = legalMoves(played.pos).filter((move) => move.from === from && move.to === to)
              if (hits.length === 0) {
                setSel(from)
                return
              }
              if (hits[0]!.promotion) {
                setSel(from)
                setPromo(to)
                return
              }
              send({ type: 'move', from, to, promotion: null })
              setSel(null)
            }}
            onPromo={(piece) => {
              if (sel === null || promo === null) return
              send({ type: 'move', from: sel, to: promo, promotion: piece })
              setSel(null)
              setPromo(null)
            }}
          />
        </div>
        {bare && (
          <div className="bare-tools">
            {yourSetup && (
              <button className="btn primary bare-ready" type="button" onClick={() => send({ type: 'ready' })}>
                {t.ready}
              </button>
            )}
            <FocusToggle bare onToggle={() => setBare(false)} />
          </div>
        )}
        {!bare && <div className="side">
          <aside className="panel">
            <div className="panel-head">
              <p className="eyebrow">{t.online} · {room.code}</p>
              <div className="panel-tools">
                <FocusToggle bare={false} onToggle={() => setBare(true)} />
              </div>
            </div>
            <h2 className="status">{status}</h2>
            {you && <p className="note">{you === 'w' ? t.youWhite : t.youBlack}</p>}
            {room.guestJoined && !room.opponentOnline && !room.result && <p className="note">{t.opponentOffline}</p>}
            {yourSetup && <p className="note">{t.setupHint}</p>}
            {room.drawOffer && <p className="note">{t.drawNote}</p>}
            {browsing && <p className="note">{t.browseNote}</p>}
            {room.phase === 'play' && (
              <div className="moves" aria-label={t.moves}>
                {rows.length === 0 && <p className="note">{t.noMoves}</p>}
                {rows.map((row) => (
                  <div className="move-row" key={row.n}>
                    <span className="move-no">{row.n}</span>
                    <span className={ply === row.n * 2 - 1 ? 'on' : ''}>{row.w}</span>
                    <span className={ply === row.n * 2 ? 'on' : ''}>{row.b}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="stack">
              {yourSetup && (
                <button className="btn primary" type="button" onClick={() => send({ type: 'ready' })}>{t.ready}</button>
              )}
              {room.result && (
                <button className="btn primary" type="button" onClick={() => go('/')}>{t.toStart}</button>
              )}
              {askResign && !room.result && (
                <>
                  <p className="note">{t.resignAsk}</p>
                  <button className="btn danger" type="button" onClick={() => { send({ type: 'resign' }); setAskResign(false) }}>{t.yes}</button>
                  <button className="btn ghost" type="button" onClick={() => setAskResign(false)}>{t.no}</button>
                </>
              )}
              {((room.phase === 'setup' && you) || yourTurn) && !room.result && !askResign && (
                <button className="btn danger" type="button" onClick={() => setAskResign(true)}>{t.resign}</button>
              )}
              {yourTurn && !askResign && !answering && room.drawOffer === null && (
                <button className="btn" type="button" onClick={() => send({ type: 'offer' })}>{t.draw}</button>
              )}
              {answering && (
                <>
                  <button className="btn primary" type="button" onClick={() => send({ type: 'accept' })}>{t.acceptDraw}</button>
                  <button className="btn ghost" type="button" onClick={() => send({ type: 'decline' })}>{t.decline}</button>
                </>
              )}
            </div>
          </aside>
          {room.phase === 'play' && (
            <div className="scrub">
              <button className="btn" type="button" aria-label={t.prev} disabled={ply === 0} onClick={() => { atTipRef.current = false; setPly((current) => Math.max(0, current - 1)); setSel(null); setPromo(null) }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 L7 12 L15 20" /></svg>
              </button>
              <button className="btn" type="button" aria-label={t.next} disabled={ply === room.moves.length} onClick={() => { setPly((current) => { const next = Math.min(room.moves.length, current + 1); atTipRef.current = next === room.moves.length; return next }); setSel(null); setPromo(null) }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 L17 12 L9 20" /></svg>
              </button>
            </div>
          )}
        </div>}
      </div>
    </main>
  )
}
