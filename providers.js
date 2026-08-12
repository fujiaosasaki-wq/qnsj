/* ============================================
   AI Nexus · Provider Presets
   Compatible with OpenAI / Anthropic / Gemini APIs
   ============================================ */

const PROVIDER_PRESETS = {
  openai: {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    path: '/chat/completions',
    model: 'gpt-4o-mini',
    protocol: 'openai',
    color: '#10a37f',
  },
  anthropic: {
    name: 'Anthropic Claude',
    baseUrl: 'https://api.anthropic.com/v1',
    path: '/messages',
    model: 'claude-3-5-sonnet-latest',
    protocol: 'anthropic',
    color: '#d97757',
  },
  gemini: {
    name: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    path: '/models/{model}:generateContent',
    model: 'gemini-1.5-flash',
    protocol: 'gemini',
    color: '#4285f4',
  },
  deepseek: {
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    path: '/chat/completions',
    model: 'deepseek-chat',
    protocol: 'openai',
    color: '#4d6bfe',
  },
  moonshot: {
    name: '月之暗面 Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    path: '/chat/completions',
    model: 'moonshot-v1-8k',
    protocol: 'openai',
    color: '#1a1a1a',
  },
  zhipu: {
    name: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    path: '/chat/completions',
    model: 'glm-4-flash',
    protocol: 'openai',
    color: '#3478f6',
  },
  qwen: {
    name: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    path: '/chat/completions',
    model: 'qwen-turbo',
    protocol: 'openai',
    color: '#ff6a00',
  },
  doubao: {
    name: '豆包 (火山引擎)',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    path: '/chat/completions',
    model: 'doubao-lite-32k',
    protocol: 'openai',
    color: '#247eff',
  },
  ollama: {
    name: 'Ollama (本地)',
    baseUrl: 'http://localhost:11434/v1',
    path: '/chat/completions',
    model: 'llama3.1',
    protocol: 'openai',
    color: '#000000',
  },
  custom: {
    name: '自定义',
    baseUrl: '',
    path: '/chat/completions',
    model: '',
    protocol: 'openai',
    color: '#7c5cff',
  },
};

/* Default model suggestions shown in UI */
const MODEL_SUGGESTIONS = {
  openai: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'o1-mini', 'o1-preview'],
  anthropic: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest', 'claude-3-opus-latest'],
  gemini: ['gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-2.0-flash-exp'],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
  moonshot: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k'],
  zhipu: ['glm-4-flash', 'glm-4-plus', 'glm-4-air'],
  qwen: ['qwen-turbo', 'qwen-plus', 'qwen-max'],
  doubao: ['doubao-lite-32k', 'doubao-pro-32k', 'doubao-pro-128k'],
  ollama: ['llama3.1', 'qwen2.5', 'gemma2', 'mistral'],
  custom: [],
};

/* Color palette for auto-assigning new models */
const COLOR_PALETTE = [
  '#7c5cff', '#ff6ec7', '#5ac8fa', '#34c759', '#ff9f0a',
  '#ff3b30', '#af52de', '#5856d6', '#ff2d55', '#00c7be',
  '#a2845e', '#8e8e93', '#30b0c7', '#bf5af2', '#ffd60a',
];

/* ============================================================
   Unified API caller
   Supports: openai, anthropic, gemini
   ============================================================ */

async function callAI(model, prompt, systemPrompt = '') {
  const proto = model.protocol || 'openai';
  const baseUrl = (model.baseUrl || '').replace(/\/+$/, '');

  // Build URL. If proxy is set, send the request to the proxy and the proxy
  // will forward to the actual provider URL. The proxy URL is expected to
  // accept { baseUrl, apiKey, protocol, model, messages }.
  const proxy = state.proxyUrl.trim();
  if (proxy) {
    return await callViaProxy({ proxy, model, prompt, systemPrompt });
  }

  // No proxy: try direct. CORS may fail for some providers.
  if (!baseUrl) {
    throw new Error('未配置 Base URL');
  }
  if (!model.apiKey && proto !== 'ollama') {
    throw new Error('未配置 API Key');
  }

  try {
    if (proto === 'openai') return await callOpenAI(baseUrl, model, prompt, systemPrompt);
    if (proto === 'anthropic') return await callAnthropic(baseUrl, model, prompt, systemPrompt);
    if (proto === 'gemini') return await callGemini(baseUrl, model, prompt, systemPrompt);
    throw new Error('未知协议: ' + proto);
  } catch (err) {
    if (err.name === 'TypeError' && /fetch/i.test(err.message)) {
      throw new Error('网络/CORS 失败：请在设置中配置代理地址');
    }
    throw err;
  }
}

async function callOpenAI(baseUrl, model, prompt, systemPrompt) {
  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: prompt });

  const resp = await fetch(baseUrl + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + model.apiKey,
    },
    body: JSON.stringify({
      model: model.model,
      messages,
      temperature: 0.7,
    }),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`HTTP ${resp.status}: ${err.slice(0, 200)}`);
  }
  const data = await resp.json();
  return data.choices?.[0]?.message?.content || '(空响应)';
}

async function callAnthropic(baseUrl, model, prompt, systemPrompt) {
  const resp = await fetch(baseUrl + '/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': model.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: model.model,
      max_tokens: 2048,
      system: systemPrompt || undefined,
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`HTTP ${resp.status}: ${err.slice(0, 200)}`);
  }
  const data = await resp.json();
  return data.content?.[0]?.text || '(空响应)';
}

async function callGemini(baseUrl, model, prompt, systemPrompt) {
  const url = `${baseUrl}/models/${model.model}:generateContent?key=${model.apiKey}`;
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
  };
  if (systemPrompt) {
    body.systemInstruction = { role: 'system', parts: [{ text: systemPrompt }] };
  }
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`HTTP ${resp.status}: ${err.slice(0, 200)}`);
  }
  const data = await resp.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '(空响应)';
}

async function callViaProxy({ proxy, model, prompt, systemPrompt }) {
  const url = proxy.replace(/\/+$/, '') + '/chat';
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseUrl: model.baseUrl,
      apiKey: model.apiKey,
      protocol: model.protocol || 'openai',
      model: model.model,
      systemPrompt,
      prompt,
    }),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Proxy ${resp.status}: ${err.slice(0, 200)}`);
  }
  const data = await resp.json();
  return data.content || '(空响应)';
}
