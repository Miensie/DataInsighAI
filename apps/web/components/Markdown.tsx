"use client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Affiche le Markdown des réponses de l'assistant (titres, listes, tableaux, gras). Le HTML brut est ignoré. */
export default function Markdown({ text }: { text: string }) {
  return (
    <div className="space-y-3 leading-relaxed text-ink">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h3 className="pt-1 text-base font-semibold text-night">{children}</h3>,
          h2: ({ children }) => <h3 className="pt-1 text-base font-semibold text-night">{children}</h3>,
          h3: ({ children }) => <h3 className="pt-1 text-[0.95rem] font-semibold text-night">{children}</h3>,
          h4: ({ children }) => <h4 className="font-semibold text-night">{children}</h4>,
          p: ({ children }) => <p>{children}</p>,
          ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal space-y-1 pl-5">{children}</ol>,
          strong: ({ children }) => <strong className="font-semibold text-night">{children}</strong>,
          hr: () => <hr className="border-gray-200" />,
          code: ({ children }) => <code className="rounded bg-white px-1 py-0.5 text-[0.85em] text-night">{children}</code>,
          a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer" className="text-electric underline">{children}</a>,
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
              <table className="w-full text-left text-xs tabular-nums">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-gray-50 text-gray-600">{children}</thead>,
          th: ({ children }) => <th className="whitespace-nowrap px-3 py-2 font-medium">{children}</th>,
          td: ({ children }) => <td className="border-t border-gray-100 px-3 py-1.5">{children}</td>,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
