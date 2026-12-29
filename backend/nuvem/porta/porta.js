// Porta de entrada: entrega o app e a página do contato, e passa a API para o servidor.
const API = /^\/(auth|contacts|emergency|location|alerts|evidence|me|places|telegram|health)(\/|$)/;
const CONTATO = {
  'Cache-Control': 'no-store',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (API.test(url.pathname)) {
      const servidor = env.SERVIDOR.get(env.SERVIDOR.idFromName('unico'), { locationHint: 'sam' });
      return servidor.fetch(request);
    }
    if (url.pathname.startsWith('/acompanhar/')) {
      const pagina = await env.ASSETS.fetch(new URL('/static/acompanhar', url));
      const resposta = new Response(pagina.body, { status: pagina.status, headers: pagina.headers });
      for (const [k, v] of Object.entries(CONTATO)) resposta.headers.set(k, v);
      return resposta;
    }
    return env.ASSETS.fetch(request);
  },
};
