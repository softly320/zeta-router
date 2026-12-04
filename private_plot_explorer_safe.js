/*
 * 비캐 검색·정리기 안전 패치 로더 (v1.12.1 · 계정별 동기화 기록)
 * - 원본 private_plot_explorer_core.js를 불러와서
 *   자동화 감지 방지 패치(랜덤 대기·재시도·쿨다운·새 비캐만·응답 구조 감지)를 적용한 뒤 실행.
 * - 원본이 바뀌어 패치가 안 맞으면 실행하지 않고 알려줌(빠르게 긁는 원본이 그대로 돌지 않게).
 */
(async () => {
'use strict';
if (window.__PRIVATE_PLOT_EXPLORER_CORE_LOADED__) {
  try { window.__ZPE_SHOW__?.(); } catch (_) {}
  return;
}
const FILE = 'private_plot_explorer_core.js';
const SRCS = [
  'https://raw.githubusercontent.com/softly320/zeta-router/main/',
  'https://cdn.jsdelivr.net/gh/softly320/zeta-router@main/'
];
const OPS = [
  { t: "r",
    o: [
      "  if (window.__PRIVATE_PLOT_EXPLORER_CORE_LOADED__) return;"
    ].join("\n"),
    n: [
      "  if (window.__PRIVATE_PLOT_EXPLORER_CORE_LOADED__) {",
      "    try { window.__ZPE_SHOW__?.(); } catch {}",
      "    return;",
      "  }"
    ].join("\n") },
  { t: "r",
    o: [
      "  const CORE_VERSION = '1.11.1';"
    ].join("\n"),
    n: [
      "  const CORE_VERSION = '1.12.1';",
      "  // v1.12: 자동화 감지 방지 — 페이지 사이 랜덤 대기, 429/5xx 재시도(점점 길게),",
      "  // 재로딩 쿨다운, 새 비캐만 불러오기(증분), 응답 구조 변경 감지.",
      "  const SYNC_KEY = 'zeta_private_plot_explorer_sync_v1';",
      "  const PAGE_DELAY_MIN = 1800;      // 페이지 사이 최소 대기(ms)",
      "  const PAGE_DELAY_JITTER = 1700;   // + 0~1.7초 랜덤",
      "  const RELOAD_COOLDOWN = 3 * 60 * 1000; // 다시 불러오기 최소 간격 3분",
      "  const MAX_RETRY = 4;",
      "  const NEW_MARGIN = 24 * 60 * 60 * 1000; // 새 비캐만: 지난 동기화보다 하루 앞까지 겹쳐서 확인"
    ].join("\n") },
  { t: "r",
    o: [
      "  let deleting = false;",
      "  let state = loadState();"
    ].join("\n"),
    n: [
      "  let deleting = false;",
      "  let stopRequested = false;",
      "  let lastLoadMode = 'full';",
      "  let state = loadState();"
    ].join("\n") },
  { t: "r",
    o: [
      "        if (xhr.status >= 200 && xhr.status < 300) resolve(data);",
      "        else reject(new Error(`${xhr.status} ${xhr.statusText || ''}`.trim()));",
      "      };",
      "      xhr.onerror = () => reject(new Error('네트워크 오류'));"
    ].join("\n"),
    n: [
      "        if (xhr.status >= 200 && xhr.status < 300) resolve(data);",
      "        else {",
      "          const err = new Error(`${xhr.status} ${xhr.statusText || ''}`.trim());",
      "          err.status = xhr.status;",
      "          const ra = Number(xhr.getResponseHeader('Retry-After'));",
      "          if (ra > 0) err.retryAfter = ra * 1000;",
      "          reject(err);",
      "        }",
      "      };",
      "      xhr.onerror = () => { const err = new Error('네트워크 오류'); err.status = 0; reject(err); };"
    ].join("\n") },
  { t: "r",
    o: [
      "  function wait(ms) {",
      "    return new Promise(r => setTimeout(r, ms));",
      "  }"
    ].join("\n"),
    n: [
      "  function wait(ms) {",
      "    return new Promise(r => setTimeout(r, ms));",
      "  }",
      "",
      "  // 계정마다 동기화 기록을 따로 보관 (로그인 토큰 안의 계정 ID 사용, 토큰 자체는 저장 안 함)",
      "  function accountId() {",
      "    try {",
      "      const t = String(auth || '').replace(/^Bearer\\s+/i, '');",
      "      let b = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');",
      "      while (b.length % 4) b += '=';",
      "      const p = JSON.parse(decodeURIComponent(escape(atob(b))));",
      "      const id = p.sub || p.userId || p.user_id || p.uid || p.id;",
      "      if (id) return String(id);",
      "    } catch {}",
      "    return '';",
      "  }",
      "",
      "  function syncKey() {",
      "    const id = accountId();",
      "    return id ? `${SYNC_KEY}_${id}` : SYNC_KEY;",
      "  }",
      "",
      "  function loadSync() {",
      "    try { return JSON.parse(localStorage.getItem(syncKey()) || 'null') || {}; } catch { return {}; }",
      "  }",
      "",
      "  function saveSync(patch) {",
      "    try { localStorage.setItem(syncKey(), JSON.stringify({ ...loadSync(), ...patch })); } catch {}",
      "  }",
      "",
      "  function fmtTime(iso) {",
      "    const d = new Date(iso);",
      "    if (isNaN(d)) return '';",
      "    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;",
      "  }",
      "",
      "  // 429(너무 많은 요청)·5xx·네트워크 오류는 점점 길게 쉬었다가 다시 시도.",
      "  // 401/403(로그인 문제)·404 등은 재시도하지 않고 바로 알림.",
      "  async function requestWithRetry(method, url, label = '') {",
      "    let attempt = 0;",
      "    while (true) {",
      "      try {",
      "        return await request(method, url);",
      "      } catch (e) {",
      "        const st = e.status;",
      "        const retryable = st === 0 || st === 429 || (st >= 500 && st < 600);",
      "        if (!retryable || attempt >= MAX_RETRY || stopRequested) {",
      "          if (st === 401 || st === 403) {",
      "            e.message = `로그인 확인 실패(${st}) · 제타를 새로고침한 뒤 다시 실행해 주세요.`;",
      "          } else if (st === 429) {",
      "            e.message = '제타가 요청이 너무 많다고 막았습니다(429). 10분 이상 쉬었다가 다시 해 주세요.';",
      "          }",
      "          throw e;",
      "        }",
      "        attempt++;",
      "        const base = e.retryAfter || (st === 429 ? 15000 : 4000) * Math.pow(2, attempt - 1);",
      "        const ms = Math.min(base + Math.random() * 2000, 120000);",
      "        setStatus(`${label}잠깐 쉬는 중… ${Math.round(ms / 1000)}초 뒤 다시 시도 (${attempt}/${MAX_RETRY}) · 사유 ${st || '네트워크'}`, true);",
      "        await wait(ms);",
      "      }",
      "    }",
      "  }",
      "",
      "  // 제타가 응답 모양을 바꿔도 최대한 따라가도록 여러 후보를 확인.",
      "  function pickPlots(data) {",
      "    if (Array.isArray(data?.plots)) return data.plots;",
      "    if (Array.isArray(data?.items)) return data.items;",
      "    if (Array.isArray(data?.data?.plots)) return data.data.plots;",
      "    if (Array.isArray(data?.data?.items)) return data.data.items;",
      "    if (Array.isArray(data?.data)) return data.data;",
      "    if (Array.isArray(data)) return data;",
      "    return null;",
      "  }",
      "",
      "  function pickCursor(data) {",
      "    return data?.nextCursor || data?.cursor?.next || data?.pageInfo?.nextCursor ||",
      "           data?.data?.nextCursor || data?.meta?.nextCursor || null;",
      "  }"
    ].join("\n") },
  { t: "b", a: "  async function loadAllPlots() {", z: "  function creatorProfileUrl(p) {",
    n: [
      "  async function loadAllPlots(mode = 'full', opts = {}) {",
      "    if (loading) {",
      "      // 불러오는 중에 다시 누르면 중지",
      "      stopRequested = true;",
      "      setStatus('중지하는 중… 지금 페이지까지만 받고 멈춥니다.');",
      "      return;",
      "    }",
      "    if (deleting) return;",
      "",
      "    const sync = loadSync();",
      "    const since = Date.now() - Date.parse(sync.lastLoadAt || 0);",
      "    if (!opts.force && since < RELOAD_COOLDOWN) {",
      "      const left = Math.ceil((RELOAD_COOLDOWN - since) / 1000);",
      "      setStatus(`방금 불러왔어요. 자동화로 보이지 않게 ${left}초 뒤에 다시 눌러 주세요.`, true);",
      "      return;",
      "    }",
      "",
      "    let threshold = 0;",
      "    if (mode === 'new') {",
      "      if (!sync.lastSyncAt) {",
      "        setStatus('아직 전체를 한 번도 불러온 기록이 없어요. 먼저 「새로고침」으로 전체를 한 번 불러와 주세요.', true);",
      "        return;",
      "      }",
      "      threshold = Date.parse(sync.lastSyncAt) - NEW_MARGIN;",
      "    }",
      "",
      "    loading = true;",
      "    stopRequested = false;",
      "    lastLoadMode = mode;",
      "    selectedIds.clear();",
      "    allPlots = [];",
      "    filteredPlots = [];",
      "    renderResults();",
      "    updateCounts();",
      "    const label = mode === 'new' ? '새 비캐 ' : '';",
      "    setStatus(mode === 'new'",
      "      ? `지난 동기화(${fmtTime(sync.lastSyncAt)}) 이후 바뀐 비캐만 불러오는 중…`",
      "      : '비공개 플롯을 불러오는 중… (천천히 받아요)');",
      "    if (refreshBtn) refreshBtn.textContent = '중지';",
      "    const startedAt = new Date().toISOString();",
      "    let finished = false;",
      "",
      "    try {",
      "      if (!auth) {",
      "        setStatus('Zeta 인증정보를 아직 못 찾았습니다. Creator Center를 한 번 열거나 페이지를 새로고침한 뒤 다시 눌러주세요.', true);",
      "        return;",
      "      }",
      "      saveSync({ lastLoadAt: startedAt });",
      "",
      "      let cursor = null;",
      "      let page = 0;",
      "      const seen = new Set();",
      "      let reachedOld = false;",
      "",
      "      do {",
      "        if (page > 0) await wait(PAGE_DELAY_MIN + Math.random() * PAGE_DELAY_JITTER);",
      "        if (stopRequested) break;",
      "        page++;",
      "        let url = `${API}/v1/plots/creator?limit=200&isPrivate=true&orderBy.property=UPDATED_AT&orderBy.direction=DESC`;",
      "        if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;",
      "",
      "        const data = await requestWithRetry('GET', url, label);",
      "        const plots = pickPlots(data);",
      "        if (!plots) {",
      "          const keys = data && typeof data === 'object' ? Object.keys(data).join(', ') : typeof data;",
      "          throw new Error(`제타 응답 모양이 바뀐 것 같아요 (받은 항목: ${keys}). 이 문구를 Claude에게 보여주세요.`);",
      "        }",
      "",
      "        for (const p of plots) {",
      "          if (!p?.id || seen.has(p.id)) continue;",
      "          seen.add(p.id);",
      "          if (mode === 'new') {",
      "            const t = Date.parse(p.updatedAt || p.modifiedAt || p.createdAt || '');",
      "            if (t && t < threshold) { reachedOld = true; continue; }",
      "          }",
      "          if (p.status !== 'DELETED' && p.status !== 'PRERELEASE' && p.isPrivate === true) allPlots.push(p);",
      "        }",
      "",
      "        cursor = pickCursor(data);",
      "        setStatus(`${label}불러오는 중… ${allPlots.length}개 (${page}페이지)`);",
      "        if (page > 1000) throw new Error('페이지 수가 비정상적으로 많아 중단했습니다.');",
      "      } while (cursor && !reachedOld);",
      "",
      "      rebuildSearchIndex();",
      "      if (stopRequested) {",
      "        setStatus(`중지함 · 여기까지 ${allPlots.length}개 (동기화 기록은 그대로 둠)`, true);",
      "      } else {",
      "        finished = true;",
      "        saveSync({ lastSyncAt: startedAt, lastMode: mode, lastCount: allPlots.length });",
      "        setStatus(mode === 'new'",
      "          ? `완료 · 새로 생기거나 바뀐 비캐 ${allPlots.length}개 · 이 상태로 JSON을 받으면 새 것만 담겨요`",
      "          : `완료 · 비공개 플롯 ${allPlots.length}개`);",
      "      }",
      "      recompute(true);",
      "    } catch (e) {",
      "      setStatus(`불러오기 실패: ${e.message || e}`, true);",
      "    } finally {",
      "      loading = false;",
      "      stopRequested = false;",
      "      if (refreshBtn) { refreshBtn.disabled = false; refreshBtn.textContent = '새로고침'; }",
      "      renderResults();",
      "      updateCounts();",
      "    }",
      "  }",
      "",
      ""
    ].join("\n") },
  { t: "r",
    o: [
      "    const filename = `zeta_locked_public_plots_${stamp}.json`;"
    ].join("\n"),
    n: [
      "    const filename = `zeta_locked_public_plots${lastLoadMode === 'new' ? '_new' : ''}_${stamp}.json`;"
    ].join("\n") },
  { t: "r",
    o: [
      "    const filename = `zeta_personal_private_plots_${stamp}.json`;"
    ].join("\n"),
    n: [
      "    const filename = `zeta_personal_private_plots${lastLoadMode === 'new' ? '_new' : ''}_${stamp}.json`;"
    ].join("\n") },
  { t: "r",
    o: [
      "    return {",
      "      schema: 'zeta-personal-private-plots',"
    ].join("\n"),
    n: [
      "    return {",
      "      loadMode: lastLoadMode,",
      "      account: accountId(),",
      "      schema: 'zeta-personal-private-plots',"
    ].join("\n") },
  { t: "r",
    o: [
      "    return {",
      "      schema: 'zeta-locked-public-plots',"
    ].join("\n"),
    n: [
      "    return {",
      "      loadMode: lastLoadMode,",
      "      account: accountId(),",
      "      schema: 'zeta-locked-public-plots',"
    ].join("\n") },
  { t: "r",
    o: [
      "    refreshBtn.addEventListener('click', loadAllPlots);"
    ].join("\n"),
    n: [
      "    refreshBtn.addEventListener('click', () => loadAllPlots('full'));",
      "    panel.querySelector('#zpe-refresh-new').addEventListener('click', () => loadAllPlots('new'));"
    ].join("\n") },
  { t: "r",
    o: [
      "          <button id=\"zpe-refresh\" class=\"zpe-soft-btn\" type=\"button\">새로고침</button>"
    ].join("\n"),
    n: [
      "          <button id=\"zpe-refresh-new\" class=\"zpe-soft-btn\" type=\"button\" title=\"지난번 이후 새로 생기거나 바뀐 비캐만\">새 비캐만</button>",
      "          <button id=\"zpe-refresh\" class=\"zpe-soft-btn\" type=\"button\">새로고침</button>"
    ].join("\n") },
  { t: "r",
    o: [
      "        if (auth && panel && !loading && allPlots.length === 0) loadAllPlots();"
    ].join("\n"),
    n: [
      "        if (auth && panel && !loading && allPlots.length === 0) loadAllPlots('full');"
    ].join("\n") },
  { t: "r",
    o: [
      "        if (!loading && allPlots.length === 0) loadAllPlots();"
    ].join("\n"),
    n: [
      "        if (!loading && allPlots.length === 0) loadAllPlots('full');"
    ].join("\n") },
  { t: "r",
    o: [
      "  function boot() {"
    ].join("\n"),
    n: [
      "  window.__ZPE_SHOW__ = () => {",
      "    if (panel && panel.isConnected) {",
      "      document.getElementById('zpe-floating-launcher')?.remove();",
      "      panel.style.display = '';",
      "      if (content) content.hidden = false;",
      "      panel.classList.remove('zpe-minimized');",
      "    } else {",
      "      closedByUser = false;",
      "      createUI();",
      "    }",
      "  };",
      "",
      "  function boot() {"
    ].join("\n") },
  { t: "r",
    o: [
      "      await wait(450);"
    ].join("\n"),
    n: [
      "      await wait(700 + Math.random() * 900);"
    ].join("\n") }
];

function applyOps(code) {
  for (let i = 0; i < OPS.length; i++) {
    const op = OPS[i];
    if (op.t === 'r') {
      const first = code.indexOf(op.o);
      if (first < 0 || code.indexOf(op.o, first + 1) >= 0) throw new Error('패치 ' + (i + 1) + '번이 원본과 안 맞음');
      code = code.slice(0, first) + op.n + code.slice(first + op.o.length);
    } else {
      const a = code.indexOf(op.a);
      const z = code.indexOf(op.z);
      if (a < 0 || z < 0 || z < a) throw new Error('패치 ' + (i + 1) + '번 구간을 못 찾음');
      code = code.slice(0, a) + op.n + code.slice(z);
    }
  }
  return code;
}

async function getCore() {
  for (const base of SRCS) {
    try {
      const r = await fetch(base + FILE + '?cb=' + Date.now(), { cache: 'no-store' });
      if (r.ok) return await r.text();
    } catch (_) {}
  }
  throw new Error('원본 코어를 불러오지 못함');
}

try {
  const patched = applyOps(await getCore());
  (0, eval)(patched);
} catch (e) {
  alert('비캐 검색기 안전 패치 실패: ' + (e.message || e) + '\nClaude에게 이 문구를 보여주세요.');
}
})();
