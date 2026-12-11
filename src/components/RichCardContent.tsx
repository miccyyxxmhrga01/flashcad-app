"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import { parseClozeSegments } from "@/lib/cards/cloze";

interface RichCardContentProps {
  content: string;
  isCloze?: boolean;
  clozeRevealed?: boolean;
  className?: string;
}

function isSafeLinkHref(href?: string): boolean {
  if (!href) return false;
  try {
    const parsed = new URL(href, "https://flippyy.local");
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

function MarkdownBlock({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[
        [
          rehypeKatex,
          { strict: "ignore", trust: false, maxExpand: 500, maxSize: 10 },
        ],
        rehypeHighlight,
      ]}
      disallowedElements={["img"]}
      unwrapDisallowed={true}
      components={{
        p: ({ children }) => <p className="mb-2.5 last:mb-0 leading-relaxed">{children}</p>,
        ul: ({ children }) => (
          <ul className="list-disc pl-5 mb-2.5 space-y-1 text-left">{children}</ul>
        ),
        ol: ({ children }) => (
          <ol className="list-decimal pl-5 mb-2.5 space-y-1 text-left">{children}</ol>
        ),
        strong: ({ children }) => (
          <strong className="font-bold text-[var(--text-primary)]">{children}</strong>
        ),
        a: ({ href, children }) => {
          if (!isSafeLinkHref(href)) {
            return <span className="underline decoration-dotted">{children}</span>;
          }
          return (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="underline text-indigo-600 dark:text-sky-300"
            >
              {children}
            </a>
          );
        },
        code: ({ className, children, ...props }) => {
          const isBlock = Boolean(className?.includes("language-"));
          if (isBlock) {
            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          }
          return (
            <code
              className="rounded-md px-1.5 py-0.5 text-[0.88em] font-mono bg-[var(--bg-recessed)] border border-[var(--neu-border)] text-indigo-600 dark:text-sky-300"
              {...props}
            >
              {children}
            </code>
          );
        },
        pre: ({ children }) => (
          <pre className="neu-code-well my-3 text-left">{children}</pre>
        ),
        table: ({ children }) => (
          <div className="overflow-x-auto my-3 rounded-xl neu-inset p-2">
            <table className="w-full text-sm border-collapse">{children}</table>
          </div>
        ),
        th: ({ children }) => (
          <th className="text-left font-semibold px-2.5 py-1.5 border-b border-[var(--neu-border)]">
            {children}
          </th>
        ),
        td: ({ children }) => (
          <td className="px-2.5 py-1.5 border-b border-[var(--neu-border)]/50">
            {children}
          </td>
        ),
      }}
    >
      {text}
    </ReactMarkdown>
  );
}

export function RichCardContent({
  content,
  isCloze = false,
  clozeRevealed = false,
  className = "",
}: RichCardContentProps) {
  if (!isCloze) {
    return (
      <div className={`select-text text-[var(--text-primary)] ${className}`}>
        <MarkdownBlock text={content} />
      </div>
    );
  }

  const segments = parseClozeSegments(content);
  return (
    <div
      className={`select-text text-[var(--text-primary)] leading-relaxed text-base sm:text-lg ${className}`}
    >
      {segments.map((seg, i) => {
        if (seg.kind === "text") {
          return (
            <span key={i} className="whitespace-pre-wrap">
              {seg.value}
            </span>
          );
        }

        if (!clozeRevealed) {
          return (
            <span
              key={i}
              className="neu-inset inline-flex items-center mx-1 px-2.5 py-0.5 rounded-lg text-sm font-semibold text-indigo-600 dark:text-sky-300 border border-indigo-400/40"
            >
              {seg.hint ? `[${seg.hint}]` : "[ ... ]"}
            </span>
          );
        }

        return (
          <span
            key={i}
            className="inline-flex items-center mx-1 px-2.5 py-0.5 rounded-lg text-sm font-bold text-white shadow-sm"
            style={{ background: "var(--grad-primary)" }}
          >
            {seg.answer}
          </span>
        );
      })}
    </div>
  );
}
