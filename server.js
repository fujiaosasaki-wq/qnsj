/* ============================================
   AI Nexus · CORS Proxy Server (Optional)
   Run: node server.js [port]
   ============================================ */

const http = require('http');
const https = require('https');
const { URL } = require('url');

const PORT = parseInt(process.argv[2] || process.env.PORT || '8787', 10);

const server = http.createServer(async (req, res) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }

  // Health
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { ...corsHeaders(), 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'ai-nexus-proxy', version: '1.0' }));
    return;
  }

  // Main chat endpoint
  if (req.method === 'POST' && req.url === '/chat') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        const { baseUrl, apiKey, protocol, model, systemPrompt, prompt } = data;
        if (!baseUrl || !model) {
          throw new Error('baseUrl and model are required');
        }
        const content = await forwardToProvider({ baseUrl, apiKey, protocol, model, systemPrompt, prompt });
        res.writeHead(200, { ...corsHeaders(), 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ content }));
      } catch (err) {
        res.writeHead(500, { ...corsHeaders(), 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message || String(err) }));
      }
    });
    return;
  }

  res.writeHead(404, corsHeaders());
  res.end('Not Found');
});

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key, anthropic-version, anthropic-dangerous-direct-browser-access',
  };
}

async function forwardToProvider({ baseUrl, apiKey, protocol, model, systemPrompt, prompt }) {
  protocol = protocol || 'openai';
  const base = baseUrl.replace(/\/+$/, '');

  if (protocol === 'openai') {
    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: prompt });
    const data = await postJSON(base + '/chat/completions', {
      model,
      messages,
      temperature: 0.7,
    }, {
      'Authorization': 'Bearer ' + (apiKey || ''),
    });
    return data.choices?.[0]?.message?.content || '(空响应)';
  }

  if (protocol === 'anthropic') {
    const data = await postJSON(base + '/messages', {
      model,
      max_tokens: 2048,
      system: systemPrompt || undefined,
      messages: [{ role: 'user', content: prompt }],
    }, {
      'x-api-key': apiKey || '',
      'anthropic-version': '2023-06-01',
    });
    return data.content?.[0]?.text || '(空响应)';
  }

  if (protocol === 'gemini') {
    const url = `${base}/models/${model}:generateContent?key=${encodeURIComponent(apiKey || '')}`;
    const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }] };
    if (systemPrompt) body.systemInstruction = { role: 'system', parts: [{ text: systemPrompt }] };
    const data = await postJSON(url, body, {});
    return data.candidates?.[0]?.content?.parts?.[0]?.text || '(空响应)';
  }

  throw new Error('Unknown protocol: ' + protocol);
}

function postJSON(urlString, body, extraHeaders) {
  return new Promise((resolve, reject) => {
    let url;
    try { url = new URL(urlString); } catch (e) { return reject(new Error('Invalid URL: ' + urlString)); }
    const lib = url.protocol === 'https:' ? https : http;
    const data = Buffer.from(JSON.stringify(body));
    const opts = {
      method: 'POST',
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname + url.search,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length,
        ...extraHeaders,
      },
    };
    const req = lib.request(opts, (resp) => {
      let chunks = '';
      resp.on('data', (c) => (chunks += c));
      resp.on('end', () => {
        if (resp.statusCode >= 200 && resp.statusCode < 300) {
          try { resolve(JSON.parse(chunks)); } catch (e) { reject(new Error('Bad JSON: ' + chunks.slice(0, 200))); }
        } else {
          reject(new Error(`Upstream HTTP ${resp.statusCode}: ${chunks.slice(0, 300)}`));
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

server.listen(PORT, () => {
  console.log(`\n✨ AI Nexus proxy running on http://localhost:${PORT}`);
  console.log(`   在前端设置中填写代理地址: http://localhost:${PORT}/v1\n`);
});
