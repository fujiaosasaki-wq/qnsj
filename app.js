/* ============================================
   AI Nexus · Main App
   ============================================ */

// ================ State ================
const STORAGE_KEY = 'ai_nexus_state_v1';

const state = {
  models: [],          // {id, name, baseUrl, apiKey, model, protocol, color, enabled}
  coordinatorId: null, // id of coordinator model
  activeIds: [],       // ids of currently selected parallel models
  mode: 'parallel',    // 'parallel' | 'coordinator'
  coordinatorPrompt: '',
  proxyUrl: '',
  messages: [],        // {role, content, cards:[{modelId, content, status}]}
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const uid = () => Math.random().toString(36).slice(2, 10);
const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ================ Storage ================
function save() {
  const data = {
    models: state.models,
    coordinatorId: state.coordinatorId,
    activeIds: state.activeIds,
    mode: state.mode,
    coordinatorPrompt: state.coordinatorPrompt,
    proxyUrl: state.proxyUrl,
  };
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch {}
}
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    Object.assign(state, data);
  } catch {}
}

// ================ Mock AI (for demo / when no key) ================
const MOCK_REPLIES = {
  poem: '秋风轻抚落叶黄，\n桂香飘入小轩窗。\n一帘幽梦随云远，\n独坐窗前数月光。',
  code: `def quick_sort(arr):\n    if len(arr) <= 1:\n        return arr\n    pivot = arr[len(arr) // 2]\n    left = [x for x in arr if x < pivot]\n    mid = [x for x in arr if x == pivot]\n    right = [x for x in arr if x > pivot]\n    return quick_sort(left) + mid + quick_sort(right)\n\nprint(quick_sort([3,6,8,10,1,2,1]))  # [1,1,2,3,6,8,10]`,
  quantum: '量子纠缠指的是两个或多个粒子在相互作用后，它们的量子态会变得相互关联，即使相隔很远，测量其中一个粒子的状态会瞬间影响另一个粒子的状态。这种"幽灵般的超距作用"（爱因斯坦语）不传递信息，但违背了经典物理的局域性原理。',
  react: 'React 与 Vue 的核心差异：\n• 范式：React 是 UI 库（函数式），Vue 是渐进式框架\n• 模板：React 用 JSX 把 HTML 写进 JS；Vue 用模板语法（HTML 属性式指令）\n• 响应式：React 手动 setState/hooks；Vue 3 基于 Proxy 自动追踪\n• 生态：React 生态更庞大；Vue 文档/中文支持更友好',
};

function mockReply(prompt) {
  const p = prompt.toLowerCase();
  if (/诗|poem|秋天|秋/.test(prompt)) return MOCK_REPLIES.poem;
  if (/排序|sort|quicksort|快速/.test(prompt)) return MOCK_REPLIES.code;
  if (/量子|quantum|纠缠/.test(prompt)) return MOCK_REPLIES.quantum;
  if (/react.*vue|vue.*react|对比/.test(prompt)) return MOCK_REPLIES.react;
  return `（本地模拟回答）这是一个关于"${prompt.slice(0, 40)}"的示例回答。请在设置中配置真实 API Key 以调用在线模型。`;
}

function mockPlan(userPrompt) {
  // Heuristic: split the user prompt into 2-3 sub-tasks based on simple cues
  const lower = userPrompt.toLowerCase();
  const tasks = [];
  if (/和|与|以及|以及|同时|并且|还|also|and/.test(userPrompt)) {
    const parts = userPrompt.split(/[，,；;和与及]/).map(s => s.trim()).filter(s => s.length > 1);
    parts.slice(0, 4).forEach((p, i) => {
      tasks.push({ prompt: p });
    });
  }
  if (tasks.length < 2) {
    // Generic 3-way breakdown
    tasks.length = 0;
    tasks.push({ prompt: `用简洁的语言解释"${userPrompt}"的核心概念（不超过100字）。` });
    tasks.push({ prompt: `针对"${userPrompt}"给出一个具体的例子或代码片段。` });
    tasks.push({ prompt: `列出与"${userPrompt}"相关的3个扩展知识点或常见误区。` });
  }
  return tasks.map((t, i) => ({ id: 't' + (i+1), prompt: t.prompt }));
}

function mockSynthesize(userPrompt, subResults) {
  const sections = subResults.map((r, i) => `**子任务 ${i+1}：**\n${r}`).join('\n\n');
  return `【统筹 AI 综合】\n\n用户问题：${userPrompt}\n\n${sections}\n\n---\n以上内容由多个子任务 AI 协同完成。`;
}

// ================ View switching ================
function showView(name) {
  $$('.view').forEach(v => v.classList.remove('active'));
  $('#view-' + name).classList.add('active');
  if (name === 'settings') renderSettings();
}

// ================ Render: model strip ================
function renderModelStrip() {
  const strip = $('#modelStrip');
  strip.innerHTML = '';
  if (state.mode === 'coordinator') {
    const coordinator = state.models.find(m => m.id === state.coordinatorId && m.enabled);
    const c = coordinator || state.models.find(m => m.enabled);
    if (!c) {
      strip.innerHTML = '<div class="chip" style="cursor:default;opacity:0.6">未配置统筹 AI</div>';
    } else {
      const chip = document.createElement('div');
      chip.className = 'chip active';
      chip.style.setProperty('--c', c.color);
      chip.innerHTML = `<span class="dot"></span>统筹：${escHtml(c.name)} <span style="opacity:.7;font-size:11px;margin-left:4px">· ${escHtml(c.model || '默认')}</span>`;
      strip.appendChild(chip);
    }
    // Show sub-task chips
    state.models.filter(m => m.enabled).forEach(m => {
      if (m.id === state.coordinatorId) return;
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.style.setProperty('--c', m.color);
      chip.innerHTML = `<span class="dot"></span>${escHtml(m.name)}`;
      strip.appendChild(chip);
    });
  } else {
    if (state.models.length === 0) {
      strip.innerHTML = '<div class="chip" style="cursor:default;opacity:0.6">请先在设置中添加模型</div>';
      return;
    }
    state.models.filter(m => m.enabled).forEach(m => {
      const chip = document.createElement('div');
      chip.className = 'chip';
      const active = state.activeIds.includes(m.id);
      if (active) chip.classList.add('active');
      chip.style.setProperty('--c', m.color);
      chip.innerHTML = `<span class="dot"></span>${escHtml(m.name)}`;
      chip.onclick = () => {
        if (state.activeIds.includes(m.id)) {
          state.activeIds = state.activeIds.filter(x => x !== m.id);
        } else {
          state.activeIds.push(m.id);
        }
        save();
        renderModelStrip();
        updateModeIndicator();
      };
      strip.appendChild(chip);
    });
    if (state.activeIds.length === 0) {
      const first = strip.querySelector('.chip');
      if (first) first.click();
    }
  }
}

function updateModeIndicator() {
  const el = $('#modeIndicator');
  if (state.mode === 'coordinator') {
    const c = state.models.find(m => m.id === state.coordinatorId);
    el.textContent = c ? `统筹模式 · ${c.name}` : '统筹模式';
  } else {
    el.textContent = `并行模式 · ${state.activeIds.length} 个模型`;
  }
}

// ================ Render: messages ================
function renderMessages() {
  const empty = $('#emptyState');
  const wrap = $('#messages');
  wrap.innerHTML = '';
  if (state.messages.length === 0) {
    empty.style.display = 'flex';
    return;
  }
  empty.style.display = 'none';
  state.messages.forEach(m => {
    if (m.role === 'user') {
      const div = document.createElement('div');
      div.className = 'msg msg-user';
      div.innerHTML = `<div class="bubble-user">${escHtml(m.content)}</div>`;
      wrap.appendChild(div);
    } else {
      // group
      const group = document.createElement('div');
      group.className = 'msg-ai-group';
      if (m.plan && m.plan.length) {
        const plan = document.createElement('div');
        plan.className = 'plan-card';
        plan.innerHTML = `
          <div class="plan-head">
            <span class="label">统筹 AI · 任务拆解</span>
          </div>
          <div class="plan-list">
            ${m.plan.map((t, i) => {
              const assigned = state.models.find(mm => mm.id === t.assignedTo);
              return `<div class="plan-item">
                <span class="num">${i+1}</span>
                <span>${escHtml(t.prompt)}</span>
                <span class="assign" style="--c:${assigned?.color || '#8e8e93'};color:${assigned?.color || '#8e8e93'}">${escHtml(assigned?.name || '待分配')}</span>
              </div>`;
            }).join('')}
          </div>
        `;
        group.appendChild(plan);
      }
      m.cards.forEach(card => {
        const ai = state.models.find(mm => mm.id === card.modelId);
        const c = document.createElement('div');
        c.className = 'ai-card';
        c.style.setProperty('--c', ai?.color || '#7c5cff');
        const status = card.status;
        c.innerHTML = `
          <div class="ai-head">
            <div class="ai-avatar">${escHtml((ai?.name || 'AI').slice(0,1))}</div>
            <div class="ai-name">${escHtml(ai?.name || 'AI')}</div>
            <div class="ai-tag">${escHtml(ai?.model || '')}</div>
            <div class="ai-status">${status === 'loading' ? '<span class="spin"></span>思考中…' : status === 'error' ? '⚠️ 失败' : ''}</div>
          </div>
          <div class="ai-body">${status === 'loading' ? '<span style="color:var(--text-3)">等待回答…</span>' : renderMd(card.content || '')}</div>
          <div class="ai-actions">
            <button class="ai-act" data-act="copy">复制</button>
            <button class="ai-act" data-act="retry">重试</button>
          </div>
        `;
        c.querySelector('[data-act="copy"]').onclick = () => {
          navigator.clipboard.writeText(card.content || '').then(() => toast('已复制'));
        };
        c.querySelector('[data-act="retry"]').onclick = () => {
          retryCard(m, card);
        };
        group.appendChild(c);
      });
      if (m.final) {
        const f = document.createElement('div');
        f.className = 'final-card';
        f.innerHTML = `
          <div class="final-head">
            <span class="label">✦ 统筹 AI · 综合回答</span>
          </div>
          <div class="ai-body">${renderMd(m.final)}</div>
        `;
        group.appendChild(f);
      }
      wrap.appendChild(group);
    }
  });
  // scroll to bottom
  requestAnimationFrame(() => {
    const sc = $('#chatScroll');
    sc.scrollTop = sc.scrollHeight;
  });
}

// Lightweight markdown -> HTML (no external libs)
function renderMd(text) {
  if (!text) return '';
  // Escape first
  let s = escHtml(text);
  // Code blocks ```
  s = s.replace(/```(\w*)\n([\s\S]*?)```/g, (m, lang, code) => {
    return `<pre><code class="lang-${lang}">${code.trim()}</code></pre>`;
  });
  // Inline code
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  // Bold
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Headings
  s = s.replace(/^### (.+)$/gm, '<h3 style="margin:10px 0 4px;font-size:15px">$1</h3>');
  s = s.replace(/^## (.+)$/gm, '<h2 style="margin:12px 0 6px;font-size:16px">$1</h2>');
  // Lists
  s = s.replace(/(^|\n)((?:- .+(?:\n|$))+)/g, (m, pre, list) => {
    const items = list.trim().split('\n').map(l => l.replace(/^- /, '')).map(l => `<li>${l}</li>`).join('');
    return `${pre}<ul>${items}</ul>`;
  });
  s = s.replace(/(^|\n)((?:\d+\. .+(?:\n|$))+)/g, (m, pre, list) => {
    const items = list.trim().split('\n').map(l => l.replace(/^\d+\. /, '')).map(l => `<li>${l}</li>`).join('');
    return `${pre}<ol>${items}</ol>`;
  });
  // Paragraphs
  s = s.split(/\n{2,}/).map(p => p.includes('<h') || p.includes('<ul') || p.includes('<ol') || p.includes('<pre') ? p : `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
  return s;
}

// ================ Toast ================
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

// ================ Settings rendering ================
function renderSettings() {
  // Coordinator select
  const sel = $('#coordinatorSelect');
  sel.innerHTML = '';
  if (state.models.length === 0) {
    sel.innerHTML = '<option value="">（请先添加模型）</option>';
  } else {
    // Ensure coordinatorId points to a valid model
    if (!state.models.find(m => m.id === state.coordinatorId)) {
      state.coordinatorId = state.models[0].id;
      save();
    }
    state.models.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name + ' — ' + (m.model || '(未填)');
      if (m.id === state.coordinatorId) opt.selected = true;
      sel.appendChild(opt);
    });
  }
  $('#coordinatorPrompt').value = state.coordinatorPrompt;
  $('#proxyUrl').value = state.proxyUrl;
  renderModelsList();
}

function renderModelsList() {
  const list = $('#modelsList');
  list.innerHTML = '';
  if (state.models.length === 0) {
    list.innerHTML = '<div style="text-align:center;color:var(--text-3);font-size:13px;padding:18px 0">还没有模型，点击右上角「+ 添加」开始</div>';
    return;
  }
  state.models.forEach(m => {
    const row = document.createElement('div');
    row.className = 'model-row' + (m.enabled ? '' : ' disabled');
    row.style.setProperty('--c', m.color);
    const initial = (m.name || 'M').slice(0, 1).toUpperCase();
    row.innerHTML = `
      <div class="av">${escHtml(initial)}</div>
      <div class="info">
        <div class="nm">${escHtml(m.name)}</div>
        <div class="md">${escHtml(m.model || '(未填模型)')} · ${escHtml(m.baseUrl || '')}</div>
      </div>
      <div class="row-actions">
        <label class="switch" title="启用">
          <input type="checkbox" ${m.enabled ? 'checked' : ''}/>
          <span class="slider"></span>
        </label>
        <button data-act="edit" title="编辑">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button data-act="del" class="del" title="删除">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6"/></svg>
        </button>
      </div>
    `;
    row.querySelector('input[type=checkbox]').onchange = (e) => {
      m.enabled = e.target.checked;
      if (!m.enabled) {
        state.activeIds = state.activeIds.filter(x => x !== m.id);
      } else if (state.activeIds.length === 0 && state.mode === 'parallel') {
        state.activeIds.push(m.id);
      }
      save(); renderModelsList(); renderModelStrip(); updateModeIndicator();
    };
    row.querySelector('[data-act=edit]').onclick = () => openModal(m);
    row.querySelector('[data-act=del]').onclick = () => {
      if (confirm('确认删除「' + m.name + '」?')) {
        state.models = state.models.filter(x => x.id !== m.id);
        state.activeIds = state.activeIds.filter(x => x !== m.id);
        if (state.coordinatorId === m.id) state.coordinatorId = state.models[0]?.id || null;
        save(); renderModelsList(); renderModelStrip(); updateModeIndicator();
        toast('已删除');
      }
    };
    list.appendChild(row);
  });
}

// ================ Modal: add/edit model ================
let modalEditing = null;
function openModal(model) {
  modalEditing = model;
  const m = model || {
    name: '', baseUrl: '', apiKey: '', model: '', protocol: 'openai',
    color: COLOR_PALETTE[state.models.length % COLOR_PALETTE.length], enabled: true,
  };
  $('#m_name').value = m.name;
  // Try to detect preset by baseUrl
  const matchedPreset = Object.entries(PROVIDER_PRESETS).find(([k, p]) => p.baseUrl && p.baseUrl === m.baseUrl);
  $('#m_preset').value = matchedPreset ? matchedPreset[0] : 'custom';
  $('#m_baseUrl').value = m.baseUrl;
  $('#m_apiKey').value = m.apiKey || '';
  $('#m_model').value = m.model;
  $('#m_color').value = m.color;
  $('#m_enabled').checked = m.enabled;
  updatePresetHint();
  $('#modalMask').classList.add('show');
}
function closeModal() {
  $('#modalMask').classList.remove('show');
  modalEditing = null;
}
function updatePresetHint() {
  const k = $('#m_preset').value;
  const preset = PROVIDER_PRESETS[k];
  if (preset && k !== 'custom') {
    if (!$('#m_baseUrl').value) $('#m_baseUrl').value = preset.baseUrl;
    if (!$('#m_model').value) $('#m_model').value = preset.model;
    const list = MODEL_SUGGESTIONS[k] || [];
    $('#presetHint').innerHTML = list.length
      ? `💡 可用模型：${list.map(x => `<code>${escHtml(x)}</code>`).join(' ')}`
      : `📝 厂商：${escHtml(preset.name)}`;
  } else {
    $('#presetHint').innerHTML = '📝 任何兼容 OpenAI / Anthropic / Gemini 协议的 API 都可以。';
  }
}
function saveModal() {
  const data = {
    id: modalEditing?.id || uid(),
    name: $('#m_name').value.trim() || '未命名',
    baseUrl: $('#m_baseUrl').value.trim(),
    apiKey: $('#m_apiKey').value,
    model: $('#m_model').value.trim(),
    protocol: $('#m_preset').value === 'custom'
      ? (PROVIDER_PRESETS.custom.protocol)
      : (PROVIDER_PRESETS[$('#m_preset').value].protocol),
    color: $('#m_color').value,
    enabled: $('#m_enabled').checked,
    preset: $('#m_preset').value,
  };
  if (!data.baseUrl) { toast('请填写 Base URL'); return; }
  if (!data.model) { toast('请填写模型 ID'); return; }
  if (modalEditing) {
    Object.assign(modalEditing, data);
  } else {
    state.models.push(data);
    if (!state.coordinatorId) state.coordinatorId = data.id;
    if (state.activeIds.length === 0 && state.mode === 'parallel') state.activeIds.push(data.id);
  }
  save();
  renderModelsList();
  renderModelStrip();
  updateModeIndicator();
  closeModal();
  toast('已保存');
}

// ================ Sending queries ================
let isSending = false;

async function send() {
  if (isSending) return;
  const input = $('#userInput');
  const text = input.value.trim();
  if (!text) return;
  isSending = true;
  $('#sendBtn').disabled = true;

  if (state.models.length === 0) {
    // No models at all -> add a default mock
    seedDefaultModels();
  }

  // Add user message
  const userMsg = { role: 'user', content: text };
  state.messages.push(userMsg);
  input.value = '';
  autoSizeInput();
  renderMessages();

  // Add AI group
  if (state.mode === 'coordinator') {
    await runCoordinator(userMsg);
  } else {
    await runParallel(userMsg);
  }

  isSending = false;
  $('#sendBtn').disabled = false;
}

async function runParallel(userMsg) {
  const ids = state.activeIds.length > 0 ? state.activeIds : state.models.filter(m => m.enabled).map(m => m.id);
  const aiGroup = { role: 'ai', plan: null, cards: [], final: null };
  state.messages.push(aiGroup);
  // create cards
  ids.forEach(id => {
    aiGroup.cards.push({ modelId: id, content: '', status: 'loading' });
  });
  renderMessages();

  // Fire all
  const tasks = ids.map(async (id, idx) => {
    const m = state.models.find(mm => mm.id === id);
    const card = aiGroup.cards[idx];
    if (!m) return;
    try {
      const content = await callAI(m, userMsg.content, '');
      card.content = content;
      card.status = 'done';
    } catch (err) {
      card.content = `❌ ${err.message || err}\n\n提示：若为 CORS 错误，请在设置中配置代理地址（可运行 \`node server.js\` 启动本地代理）。`;
      card.status = 'error';
    }
    renderMessages();
  });
  await Promise.all(tasks);
}

async function runCoordinator(userMsg) {
  const coordinator = state.models.find(m => m.id === state.coordinatorId && m.enabled)
                   || state.models.find(m => m.enabled);
  if (!coordinator) {
    state.messages.push({ role: 'ai', plan: null, cards: [{ modelId: '', content: '未配置统筹 AI，请前往设置。', status: 'error' }], final: null });
    renderMessages();
    return;
  }
  const subModels = state.models.filter(m => m.enabled && m.id !== coordinator.id);
  const aiGroup = { role: 'ai', plan: null, cards: [], final: null };
  state.messages.push(aiGroup);
  renderMessages();

  // 1) Plan
  const planSys = state.coordinatorPrompt || DEFAULT_COORDINATOR_PROMPT;
  const planPrompt = `请把下面用户的问题拆解成 2-${Math.max(2, subModels.length)} 个子任务（不超过 ${subModels.length || 3} 个）。
要求严格返回 JSON，格式为：
{"tasks":[{"prompt":"...","suggest":"model name or id"}]}
- prompt: 子任务的问题
- suggest: 建议由哪个模型回答（使用模型名或 id 匹配）；如果不确定，置空字符串 ""

可用的子任务模型：
${subModels.map(m => `- id=${m.id}  name=${m.name}  model=${m.model}`).join('\n') || '（无可用子模型）'}

用户问题：${userMsg.content}`;

  let plan;
  try {
    const raw = await callAI(coordinator, planPrompt, planSys);
    plan = parsePlan(raw);
  } catch (err) {
    plan = mockPlan(userMsg.content);
  }
  if (!plan || !plan.length) plan = mockPlan(userMsg.content);
  // Distribute: assign tasks to sub-models (round-robin if no suggestion)
  plan = plan.map((t, i) => {
    let assigned = null;
    if (t.suggest) {
      assigned = subModels.find(m => m.id === t.suggest || m.name === t.suggest || m.model === t.suggest);
    }
    if (!assigned) assigned = subModels[i % Math.max(1, subModels.length)] || null;
    return { ...t, assignedTo: assigned?.id || null };
  });
  aiGroup.plan = plan;
  // create cards
  plan.forEach(t => {
    aiGroup.cards.push({ modelId: t.assignedTo || '', content: '', status: 'loading', taskPrompt: t.prompt });
  });
  renderMessages();

  // 2) Run sub-tasks
  const tasks = plan.map(async (t, idx) => {
    const card = aiGroup.cards[idx];
    const m = state.models.find(mm => mm.id === t.assignedTo);
    if (!m) {
      card.status = 'error';
      card.content = '⚠️ 没有可用的子任务 AI 来执行此任务。请在设置中添加子模型。';
      renderMessages();
      return null;
    }
    try {
      const content = await callAI(m, t.prompt, '');
      card.content = content;
      card.status = 'done';
    } catch (err) {
      card.content = `❌ ${err.message || err}`;
      card.status = 'error';
    }
    renderMessages();
    return card;
  });
  const results = await Promise.all(tasks);

  // 3) Synthesize
  const subAnswers = results.filter(Boolean).map(c => c.content).filter(Boolean);
  if (subAnswers.length === 0) {
    aiGroup.final = '⚠️ 所有子任务都失败了，无法生成综合回答。';
    renderMessages();
    return;
  }
  const synthSys = '你是统筹 AI。请基于多个子任务 AI 的回答，给用户一个清晰、完整、有条理的综合回答。可以融合不同视角、删去冗余、指出冲突。';
  const synthPrompt = `用户原始问题：${userMsg.content}\n\n子任务回答：\n${subAnswers.map((a, i) => `【子任务 ${i+1}】\n${a}`).join('\n\n')}\n\n请综合以上内容给出最终回答。`;
  try {
    const finalText = await callAI(coordinator, synthPrompt, synthSys);
    aiGroup.final = finalText;
  } catch (err) {
    aiGroup.final = mockSynthesize(userMsg.content, subAnswers);
  }
  renderMessages();
}

const DEFAULT_COORDINATOR_PROMPT = `你是一名统筹 AI，擅长把用户的复杂问题拆解成多个可独立回答的子任务。
- 子任务要具体、单一、可被单个 AI 完整回答
- 子任务之间尽量不重叠
- 数量控制在 2-4 个
- 输出必须是合法 JSON`;

function parsePlan(raw) {
  // Try to extract JSON from raw text
  const m = String(raw).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const obj = JSON.parse(m[0]);
    if (!Array.isArray(obj.tasks)) return null;
    return obj.tasks.slice(0, 5).map(t => ({
      prompt: String(t.prompt || '').trim(),
      suggest: String(t.suggest || t.model || '').trim(),
    })).filter(t => t.prompt);
  } catch {
    return null;
  }
}

async function retryCard(groupMsg, card) {
  const m = state.models.find(mm => mm.id === card.modelId);
  if (!m) { toast('模型已被删除'); return; }
  const lastUser = [...state.messages].reverse().find(x => x.role === 'user');
  if (!lastUser) return;
  card.status = 'loading';
  card.content = '';
  renderMessages();
  try {
    const content = await callAI(m, lastUser.content, '');
    card.content = content;
    card.status = 'done';
  } catch (err) {
    card.content = `❌ ${err.message || err}`;
    card.status = 'error';
  }
  renderMessages();
}

// ================ Seed defaults ================
function seedDefaultModels() {
  // If user has no models, add 3 demo (mock) entries so the UI is usable.
  const defaults = [
    { name: 'GPT-4o (示例)', preset: 'openai', color: '#10a37f' },
    { name: 'Claude (示例)', preset: 'anthropic', color: '#d97757' },
    { name: 'Gemini (示例)', preset: 'gemini', color: '#4285f4' },
  ];
  defaults.forEach(d => {
    const p = PROVIDER_PRESETS[d.preset];
    state.models.push({
      id: uid(),
      name: d.name,
      baseUrl: p.baseUrl,
      apiKey: '',
      model: p.model,
      protocol: p.protocol,
      color: d.color,
      enabled: true,
      preset: d.preset,
      isMock: true,
    });
  });
  state.coordinatorId = state.models[0]?.id || null;
  state.activeIds = state.models.map(m => m.id);
  save();
}

// ================ Auto-resize textarea ================
function autoSizeInput() {
  const el = $('#userInput');
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

// ================ Init / events ================
function init() {
  load();
  // first-time: seed defaults for friendlier UX
  if (state.models.length === 0) seedDefaultModels();

  // Bind events
  $('#openSettings').onclick = () => showView('settings');
  $('#closeSettings').onclick = () => showView('chat');
  $('#modeToggle').onclick = () => {
    state.mode = state.mode === 'parallel' ? 'coordinator' : 'parallel';
    save();
    renderModelStrip();
    updateModeIndicator();
    toast(state.mode === 'coordinator' ? '已切换到统筹模式' : '已切换到并行模式');
  };
  $('#sendBtn').onclick = send;
  $('#userInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  });
  $('#userInput').addEventListener('input', autoSizeInput);

  // Quick prompts
  document.addEventListener('click', (e) => {
    if (e.target.classList?.contains('qp')) {
      $('#userInput').value = e.target.textContent;
      autoSizeInput();
      send();
    }
  });

  // Settings
  $('#coordinatorSelect').onchange = (e) => {
    state.coordinatorId = e.target.value || null;
    save();
    renderModelStrip();
    updateModeIndicator();
  };
  $('#coordinatorPrompt').oninput = (e) => {
    state.coordinatorPrompt = e.target.value;
    save();
  };
  $('#proxyUrl').oninput = (e) => {
    state.proxyUrl = e.target.value.trim();
    save();
  };
  $('#addModelBtn').onclick = () => openModal(null);
  $('#modalCancel').onclick = closeModal;
  $('#modalSave').onclick = saveModal;
  $('#m_preset').onchange = updatePresetHint;
  $('#modalMask').onclick = (e) => { if (e.target.id === 'modalMask') closeModal(); };

  $('#clearAllBtn').onclick = () => {
    if (confirm('确定清除所有数据？（模型、API Key、聊天记录）')) {
      localStorage.removeItem(STORAGE_KEY);
      state.models = []; state.messages = [];
      state.coordinatorId = null; state.activeIds = [];
      seedDefaultModels();
      renderMessages();
      renderSettings();
      renderModelStrip();
      updateModeIndicator();
      showView('chat');
      toast('已重置');
    }
  };

  // Initial render
  renderModelStrip();
  renderMessages();
  updateModeIndicator();
}

document.addEventListener('DOMContentLoaded', init);
