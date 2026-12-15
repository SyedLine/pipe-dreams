import type { ReactNode } from 'react'

/** Minimal markdown for hand-written desk notes and drivers: "- " bullets, **bold**, paragraphs. No HTML is ever injected. */
function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-semibold text-fg">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  )
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const bullets = lines.filter((l) => /^[-*] /.test(l))
  const paras = lines.filter((l) => !/^[-*] /.test(l) && !l.startsWith('#'))
  return (
    <div className="space-y-1.5">
      {paras.map((p, i) => (
        <p key={i}>{inline(p)}</p>
      ))}
      {bullets.length > 0 && (
        <ul className="list-disc space-y-1 pl-4">
          {bullets.map((b, i) => (
            <li key={i}>{inline(b.slice(2))}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
