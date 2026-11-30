import { useId } from 'react'
import './IslandStudioIcon.css'

// Each moving part is its own HTML layer: a transform on a group inside one SVG moves pixel by pixel.
export function IslandStudioIcon({ seaColor }: { seaColor?: string }) {
  const id = useId()
  return (
    <span className="hub-app-icon" aria-hidden="true">
      <span className="icon-frame" style={seaColor ? { backgroundColor: seaColor } : undefined}>
        <svg className="icon-grid" viewBox="0 0 140 140">
          <defs>
            <pattern id={`${id}grid`} width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M0 0H20M0 0V20" fill="none" stroke="#a3e8d9" strokeWidth="4" />
            </pattern>
          </defs>
          <rect width="140" height="140" fill={`url(#${id}grid)`} />
        </svg>
      </span>
      <span className="icon-island">
        <svg className="icon-layer" viewBox="0 0 100 100">
          <g transform="translate(4 -0.6) scale(0.92)">
            <path
              d="M15 31H85V44C87 52 83 58 85 66C86 74 84 80 78 82C70 84 62 81 54 83C45 85 36 82 28 84C20 85 15 81 15 74C14 66 17 58 15 50Z"
              fill="#ece6a4"
              stroke="#ece6a4"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M14 31V29L19 26L31 27L43 25L55 26.5L67 25L79 26.5L86 29V31L78 35H22Z" fill="#787e8c" />
            <path
              d="M23 33H77C78 39 76 45 77 52C78 59 76 65 77 72C68 73.5 60 71 50 72C40 73 32 71 23 72C22 65 24 59 23 52C22 45 24 39 23 33Z"
              fill="#45a140"
              stroke="#45a140"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path d="M27 37H54V46L48 52H27Z" fill="#60c54a" stroke="#60c54a" strokeWidth="4" strokeLinejoin="round" />
            <path
              className="icon-river"
              d="M33 88V75L39 69H49L56 62"
              fill="none"
              stroke={seaColor ?? '#79d6c2'}
              style={seaColor ? { stroke: seaColor } : undefined}
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </svg>
        <span className="icon-pencil">
          <span className="icon-pencil-move">
            <svg className="icon-layer" viewBox="0 0 100 100">
              {/* The tip sits at 56.44 55.52, the transform-origin of the pencil layers in IslandStudioIcon.css. */}
              <g transform="translate(56.44 55.52) scale(0.92) rotate(-45)">
                <path d="M0 0L11-6H34V6H11Z" fill="#5b4636" />
                <path d="M0 0L11-6V6Z" fill="#f6c94c" />
                <path d="M0 0L4.4-2.4V2.4Z" fill="#5b4636" />
                <rect x="34" y="-6" width="4" height="12" fill="#fffae4" />
                <path d="M38-6H40A6 6 0 0 1 40 6H38Z" fill="#f29bb0" />
              </g>
            </svg>
          </span>
        </span>
      </span>
    </span>
  )
}
