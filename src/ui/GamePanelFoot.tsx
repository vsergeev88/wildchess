import type { ReactNode } from 'react'

type ConfirmProps = {
  title: string
  onYes: () => void
  onNo: () => void
  yesLabel: string
  noLabel: string
}

export function ResignConfirm({ title, onYes, onNo, yesLabel, noLabel }: ConfirmProps) {
  return (
    <div className="action-confirm" role="group" aria-label={title}>
      <p className="confirm-title">{title}</p>
      <div className="confirm-row">
        <button className="btn danger" type="button" onClick={onYes}>{yesLabel}</button>
        <button className="btn ghost" type="button" onClick={onNo}>{noLabel}</button>
      </div>
    </div>
  )
}

export function EndgameActions({
  playAgainLabel,
  toStartLabel,
  onPlayAgain,
  onToStart,
}: {
  playAgainLabel: string
  toStartLabel: string
  onPlayAgain: () => void
  onToStart: () => void
}) {
  return (
    <div className="action-confirm">
      <button className="btn primary" type="button" onClick={onPlayAgain}>{playAgainLabel}</button>
      <button className="btn ghost" type="button" onClick={onToStart}>{toStartLabel}</button>
    </div>
  )
}

export function GamePanelFoot({ children }: { children: ReactNode }) {
  return <div className="panel-foot">{children}</div>
}