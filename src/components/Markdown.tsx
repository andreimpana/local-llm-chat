import { isValidElement, memo, useRef, type ComponentPropsWithoutRef } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { CopyButton } from './CopyButton';

// Models write math as \( \) and \[ \] too; remark-math only knows $ and $$.
// Also escape "$5"-style prices so they aren't read as math. Code is left untouched.
function normalize(src: string): string {
  return src
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g)
    .map((part, i) => (i % 2 ? part : part
      .replace(/\\\[([\s\S]+?)\\\]/g, (_, t: string) => `\n$$\n${t.trim()}\n$$\n`)
      .replace(/\\\(([\s\S]+?)\\\)/g, (_, t: string) => `$${t.trim()}$`)
      .replace(/(?<![\\$])\$(?=\d)/g, '\\$')))
    .join('');
}

function Pre({ children, node: _node, ...rest }: ComponentPropsWithoutRef<'pre'> & { node?: unknown }) {
  const ref = useRef<HTMLPreElement>(null);
  let lang = '';
  if (isValidElement<{ className?: string }>(children)) {
    lang = /language-([\w+#.-]+)/.exec(children.props.className ?? '')?.[1] ?? '';
  }
  return (
    <div className="codeblock">
      <div className="codeblock-bar">
        <span>{lang || 'code'}</span>
        <CopyButton getText={() => ref.current?.innerText ?? ''} className="codeblock-copy with-text" />
      </div>
      <pre ref={ref} {...rest}>{children}</pre>
    </div>
  );
}

const components: Components = {
  pre: Pre,
  a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
  table: ({ node: _node, ...props }) => <div className="table-wrap"><table {...props} /></div>,
};

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: 'ignore' }], rehypeHighlight]}
        components={components}
      >
        {normalize(text)}
      </ReactMarkdown>
    </div>
  );
});
