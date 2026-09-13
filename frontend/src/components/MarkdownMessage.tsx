import { memo, useMemo } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import type { Citation } from '../types'
import './MarkdownMessage.css'

interface MarkdownMessageProps {
  content: string
  streaming?: boolean
  citations?: Citation[]
  onCitationClick?: (index: number) => void
}

// Configure marked options
marked.setOptions({
  gfm: true,
  breaks: true,
})

function MarkdownMessageComponent({
  content,
  streaming = false,
  citations,
  onCitationClick,
}: MarkdownMessageProps) {
  const html = useMemo(() => {
    if (!content) return ''

    // 1. Normalize model citation artifacts before markdown parsing
    // Handles 【1†L1-L4】, 【1†source】, [1|L1-L4], [1]
    const text = content
      .replace(/【(\d+)[^】]*】/g, '[$1]')
      .replace(/\[(\d+)\|[^\]]*\]/g, '[$1]')

    // 2. Parse Markdown to HTML
    let rawHtml = marked.parse(text) as string

    // 3. Transform [1], [2] citations into clear, informative badges: [Pg 1], [Pg 2]
    rawHtml = rawHtml.replace(/\[(\d+)\]/g, (_match, digits) => {
      const idx = parseInt(digits, 10)
      const cit = citations?.find((c) => c.index === idx)
      let label = `Pg ${idx}`
      let title = `Citation #${idx}`

      if (cit) {
        if (cit.page != null) {
          label = `Pg ${cit.page}`
          title = `${cit.document_name || 'Document'} · Page ${cit.page} (Source #${idx})`
        } else if (cit.section) {
          label = cit.section.length > 9 ? `§ ${cit.section.slice(0, 9)}…` : `§ ${cit.section}`
          title = `${cit.document_name || 'Document'} · ${cit.section} (Source #${idx})`
        } else {
          label = `Src ${idx}`
          title = `${cit.document_name || 'Document'} (Source #${idx})`
        }
      }

      return `<button type="button" class="inline-citation-badge" data-citation="${idx}" title="${title}"><span class="citation-icon">📄</span><span class="citation-text">${label}</span></button>`
    })

    // 4. Wrap code blocks with ChatGPT-style header with language & copy button
    rawHtml = rawHtml.replace(
      /<pre><code class="language-([^"]*)">([\s\S]*?)<\/code><\/pre>/g,
      (_match, lang, codeContent) => {
        const displayLang = lang || 'code'
        return `<div class="code-block-wrapper"><div class="code-block-header"><span class="code-lang">${displayLang}</span><button type="button" class="code-copy-btn" data-code="${encodeURIComponent(codeContent)}"><svg class="code-copy-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg><span class="code-copy-text">Copy code</span></button></div><pre><code class="language-${lang}">${codeContent}</code></pre></div>`
      }
    )

    // 5. Wrap raw <table> in a responsive scroll container
    rawHtml = rawHtml.replace(
      /<table>/g,
      '<div class="prose-table-wrapper"><table>'
    ).replace(
      /<\/table>/g,
      '</table></div>'
    )

    // 6. Sanitize HTML
    return DOMPurify.sanitize(rawHtml, {
      ADD_TAGS: ['button', 'span', 'div', 'svg', 'path', 'rect'],
      ADD_ATTR: [
        'data-citation', 'data-code', 'type', 'class', 'title', 'target',
        'viewBox', 'width', 'height', 'fill', 'stroke', 'stroke-width',
        'stroke-linecap', 'stroke-linejoin', 'd', 'x', 'y', 'rx', 'ry',
      ],
    })
  }, [content, citations])

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // 1. Handle citation badge click
    const citationTarget = (e.target as HTMLElement).closest('.inline-citation-badge') as HTMLElement | null
    if (citationTarget && onCitationClick) {
      const citationIndex = citationTarget.getAttribute('data-citation')
      if (citationIndex) {
        const parsed = parseInt(citationIndex, 10)
        if (!isNaN(parsed)) {
          onCitationClick(parsed)
        }
      }
      return
    }

    // 2. Handle code copy button click
    const codeBtn = (e.target as HTMLElement).closest('.code-copy-btn') as HTMLElement | null
    if (codeBtn) {
      const rawCode = codeBtn.getAttribute('data-code')
      if (rawCode) {
        const decoded = decodeURIComponent(rawCode)
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&amp;/g, '&')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
        void navigator.clipboard?.writeText(decoded)
        const textSpan = codeBtn.querySelector('.code-copy-text')
        if (textSpan) {
          textSpan.textContent = 'Copied!'
          codeBtn.classList.add('is-copied')
          setTimeout(() => {
            textSpan.textContent = 'Copy code'
            codeBtn.classList.remove('is-copied')
          }, 2000)
        }
      }
      return
    }
  }

  return (
    <div className="prose-chat text-sm leading-7 text-slate-800 dark:text-neutral-200" onClick={handleClick}>
      <div dangerouslySetInnerHTML={{ __html: html }} className="prose-body" />
      {streaming && (
        <span className="ml-1 inline-block h-4 w-1 animate-pulse rounded bg-teal-500 align-middle" />
      )}
    </div>
  )
}

export const MarkdownMessage = memo(MarkdownMessageComponent)
export default MarkdownMessage
