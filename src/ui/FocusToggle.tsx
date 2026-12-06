import { useI18n } from '../I18n.tsx'

type Props = {
  bare: boolean
  onToggle: () => void
}

export function FocusToggle({ bare, onToggle }: Props) {
  const { t } = useI18n()
  return (
    <button
      className="focus-toggle"
      type="button"
      aria-pressed={bare}
      aria-label={bare ? t.showPanel : t.boardOnly}
      onClick={onToggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {bare ? (
          <rect x="4" y="5" width="16" height="14" rx="1.4" />
        ) : (
          <>
            <rect x="3" y="5" width="12" height="14" rx="1.4" />
            <path d="M17.5 5.5h3v13h-3" />
          </>
        )}
      </svg>
    </button>
  )
}
