type Props = {
  label: string
  shortcut?: string
}

// Shown by CSS. Buttons carry their own accessible name.
export function Tip({ label, shortcut }: Props) {
  return (
    <span className="tip" aria-hidden="true">
      {label}
      {shortcut && <kbd>{shortcut}</kbd>}
    </span>
  )
}
