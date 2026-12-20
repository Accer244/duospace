/** Teks persyaratan: baris kosong memisah paragraf, baris berawalan "- " menjadi butir. Selalu teks biasa (tanpa HTML). */
export function TermsText({ body, className }: { body: string; className?: string }) {
  const blocks: ({ kind: 'p'; text: string } | { kind: 'ul'; items: string[] })[] = []
  for (const raw of body.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim()
    if (line === '') continue
    const bullet = /^[-*]\s+(.*)$/.exec(line)
    const last = blocks[blocks.length - 1]
    if (bullet) {
      if (last?.kind === 'ul') last.items.push(bullet[1]!)
      else blocks.push({ kind: 'ul', items: [bullet[1]!] })
    } else blocks.push({ kind: 'p', text: line })
  }
  return (
    <div className={className}>
      {blocks.map((b, i) =>
        b.kind === 'p' ? (
          <p key={i} className="mt-3 first:mt-0">
            {b.text}
          </p>
        ) : (
          <ul key={i} className="mt-3 list-disc space-y-2 pl-5 first:mt-0 marker:text-ink-soft">
            {b.items.map((t, j) => (
              <li key={j}>{t}</li>
            ))}
          </ul>
        ),
      )}
    </div>
  )
}
