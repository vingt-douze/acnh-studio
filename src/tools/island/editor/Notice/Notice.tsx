import './Notice.css'

export type NoticeMessage = { text: string; id: number }

type Props = {
  message: NoticeMessage | null
}

// The live region stays in the page so screen readers announce each new message.
export function Notice({ message }: Props) {
  return (
    <div className="notice-area" role="status" aria-live="polite">
      {message && (
        <p key={message.id} className="notice">
          {message.text}
        </p>
      )}
    </div>
  )
}
