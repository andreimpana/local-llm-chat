// Reads a web page as text for the model's fetch_url tool.

import { promises as dns } from 'node:dns';
import net from 'node:net';
import config from './config.js';
const { userAgent } = config;
import { htmlToText, truncate } from './html.js';

// Refuse private/local addresses so a web page can't make the model poke at your network.
const blocked = new net.BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 4], ['240.0.0.0', 4]]) blocked.addSubnet(a, p, 'ipv4');
for (const [a, p] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) blocked.addSubnet(a, p, 'ipv6');

async function checkPublic(url) {
  let u;
  try { u = new URL(url); } catch { throw new Error('invalid URL'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('only http(s) URLs are allowed');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  for (const { address, family } of await dns.lookup(host, { all: true })) {
    const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    const isBlocked = mapped ? blocked.check(mapped[1], 'ipv4') : blocked.check(address, family === 6 ? 'ipv6' : 'ipv4');
    if (isBlocked) throw new Error('refusing to fetch a private or local address');
  }
}

async function fetchPage(url) {
  let r;
  for (let hops = 0; ; hops++) {           // follow redirects by hand so each hop is checked
    await checkPublic(url);
    r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': userAgent, Accept: 'text/html,text/plain,*/*' } });
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) {
      if (hops >= 5) throw new Error('too many redirects');
      url = new URL(loc, url).href;
      continue;
    }
    break;
  }
  if (!r.ok) throw new Error(`the site returned HTTP ${r.status}`);
  const ctype = r.headers.get('content-type') || '';
  if (ctype.includes('pdf')) {
    return { url, title: '', text: "(This is a PDF; it can't be read here. Download it and add it under Documents.)" };
  }
  const body = (await r.text()).slice(0, 3_000_000);
  if (ctype.includes('html') || /<html/i.test(body.slice(0, 2000))) return { url, ...htmlToText(body) };
  return { url, title: '', text: truncate(body) };
}

export { fetchPage };
