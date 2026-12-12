// Tools the model can call, and how to run them.
import type { Link } from './types';

export const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'web_search',
      description: 'Search the web. Use for anything current (news, prices, weather, schedules, flights, sports) or facts you are not sure about. Returns titles, URLs and snippets.',
      parameters: { type: 'object', properties: { query: { type: 'string', description: 'The search query' } }, required: ['query'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'fetch_url',
      description: 'Read the text of a web page. Use after web_search to get details from a promising result, or when the user gives a URL.',
      parameters: { type: 'object', properties: { url: { type: 'string', description: 'Full http(s) URL' } }, required: ['url'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'calculator',
      description: 'Evaluate a math expression exactly. Use for any arithmetic beyond the trivial. Supports + - * / ^, % (modulo), parentheses, sqrt, cbrt, sin, cos, tan, asin, acos, atan, log (base 10), log2, ln, exp, abs, round, floor, ceil, min, max, pow, pi, e. Angles are in radians.',
      parameters: { type: 'object', properties: { expression: { type: 'string', description: 'e.g. (2340 * 0.175) * 1.13' } }, required: ['expression'] },
    },
  },
];

export interface ToolResult { content: string; summary: string; links?: Link[] }

type Args = Record<string, unknown>;
export const parseArgs = (a: unknown): Args => {
  if (typeof a === 'string') { try { return JSON.parse(a); } catch { return {}; } }
  return (a as Args) || {};
};

export function toolLabel(name: string, rawArgs: unknown): string {
  const a = parseArgs(rawArgs);
  if (name === 'web_search') return `Searching the web for “${a.query ?? ''}”`;
  if (name === 'fetch_url') return `Reading ${a.url ?? 'page'}`;
  if (name === 'calculator') return `Calculating ${a.expression ?? ''}`;
  return `Running ${name}`;
}

export async function runTool(name: string, rawArgs: unknown, signal: AbortSignal): Promise<ToolResult> {
  const args = parseArgs(rawArgs);
  try {
    if (name === 'web_search') {
      const q = String(args.query ?? '');
      const r = await (await fetch('/tool/search?q=' + encodeURIComponent(q), { signal })).json();
      if (r.error) return { content: 'Search failed: ' + r.error, summary: `Search failed: “${q}”` };
      const results: { title: string; url: string; snippet: string }[] = r.results;
      if (!results.length) return { content: 'No results found.', summary: `No results for “${q}”` };
      return {
        content: results.map((x, i) => `[${i + 1}] ${x.title}\n${x.url}\n${x.snippet}`).join('\n\n'),
        summary: `Searched the web for “${q}”`,
        links: results.filter(x => x.url).map(x => ({ title: x.title, url: x.url })),
      };
    }
    if (name === 'fetch_url') {
      const url = String(args.url ?? '');
      const r = await (await fetch('/tool/fetch?url=' + encodeURIComponent(url), { signal })).json();
      let host = url;
      try { host = new URL(url).hostname; } catch { /* keep raw */ }
      if (r.error) return { content: 'Could not read the page: ' + r.error, summary: `Couldn't read ${host}` };
      return { content: `Title: ${r.title}\nURL: ${r.url}\n\n${r.text}`, summary: `Read ${host}`, links: [{ title: r.title || url, url }] };
    }
    if (name === 'calculator') {
      const expr = String(args.expression ?? '');
      const v = calc(expr);
      return { content: String(v), summary: `${expr} = ${v}` };
    }
    return { content: `Unknown tool "${name}".`, summary: `Unknown tool ${name}` };
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    return { content: 'Error: ' + (e as Error).message, summary: `${name} failed: ${(e as Error).message}` };
  }
}

// Safe calculator: recursive-descent parser, no eval.
export function calc(expr: string): number | string {
  const FN: Record<string, (...a: number[]) => number> = {
    sqrt: Math.sqrt, cbrt: Math.cbrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos,
    atan: Math.atan, log: Math.log10, log10: Math.log10, log2: Math.log2, ln: Math.log, exp: Math.exp, abs: Math.abs,
    round: Math.round, floor: Math.floor, ceil: Math.ceil, min: Math.min, max: Math.max, pow: Math.pow,
  };
  const CONST: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };
  let src = String(expr).replace(/\*\*/g, '^').replace(/×/g, '*').replace(/÷/g, '/');
  if (!/[a-z]\s*\(/i.test(src)) src = src.replace(/(\d),(?=\d{3}\b)/g, '$1');   // 2,340 -> 2340 (not inside min(1,234))
  const toks = src.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[a-zA-Z_]\w*|[-+*/^%(),]|\S/gi) || [];
  let i = 0;
  const peek = () => toks[i];
  const next = () => toks[i++];
  const expect = (t: string) => { if (next() !== t) throw new Error(`expected "${t}"`); };

  const expression = (): number => {
    let v = term();
    while (peek() === '+' || peek() === '-') v = next() === '+' ? v + term() : v - term();
    return v;
  };
  const term = (): number => {
    let v = unary();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = next(), r = unary();
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  };
  const unary = (): number => {
    if (peek() === '-') { next(); return -unary(); }
    if (peek() === '+') { next(); return unary(); }
    return power();
  };
  const power = (): number => {
    const b = primary();
    if (peek() === '^') { next(); return Math.pow(b, unary()); }
    return b;
  };
  const primary = (): number => {
    const t = next();
    if (t === undefined) throw new Error('unexpected end of expression');
    if (/^[\d.]/.test(t)) return parseFloat(t);
    if (t === '(') { const v = expression(); expect(')'); return v; }
    const name = t.toLowerCase();
    if (FN[name]) {
      expect('(');
      const a = [expression()];
      while (peek() === ',') { next(); a.push(expression()); }
      expect(')');
      return FN[name](...a);
    }
    if (name in CONST) return CONST[name];
    throw new Error(`unknown symbol "${t}"`);
  };

  const v = expression();
  if (i < toks.length) throw new Error(`unexpected "${toks[i]}"`);
  if (!Number.isFinite(v)) return String(v);
  return Number.isInteger(v) ? v : parseFloat(v.toPrecision(12));
}
