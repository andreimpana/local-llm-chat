// Web search for the model's web_search tool, using search100x
// (https://github.com/AdvRahulAR/search100x) in-process. It queries several free engines
// in parallel (DuckDuckGo, Bing, Mojeek, Wikipedia, Google News, ...), merges and ranks
// the results, and skips engines that keep failing. No API key needed.

let engine = null;

async function webSearch(query, n = 6) {
  if (!engine) {
    const { EnhancedSearch } = await import('search100x');
    // Engine warnings (rate limits, tripped circuit breakers) are routine, so keep them out of the console.
    engine = new EnhancedSearch({ timeoutMs: 15000, logger: { warn() {}, log() {} } });
  }
  const { results } = await engine.search(query, { limit: n });
  if (!results.length) {
    throw new Error(
      'No results. The free search engines returned nothing, possibly because they are rate-limiting automated searches. ' +
      'Retry once with a shorter or differently worded query.');
  }
  return results.slice(0, n).map(x => ({ title: x.title || '', url: x.url || '', snippet: (x.snippet || '').slice(0, 400) }));
}

export { webSearch };
