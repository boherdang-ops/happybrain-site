// ============================================================
//  /api/views — 글 조회수·방문자 집계
//    GET  : 글별 누적 조회수 (목록 화면용)
//    POST : { path, view, visit } 집계 후 해당 글의 조회수 반환
//  교육·학습 사이트(github.io)는 'hub:' 로 시작하는 항목만 보낼 수 있습니다.
//  D1 연결(변수 이름 DB)이 없으면 아무것도 하지 않습니다.
// ============================================================
import { HUB_KEY, HUB_ORIGIN, HUB_VISITORS, VISITORS, json, kstDay, publicPages, withTables } from '../_lib/counter.js';

const BOT = /bot|crawl|spider|slurp|yeti|daumoa|daum\/|preview|facebookexternalhit|kakaotalk-scrap|headless|lighthouse|curl|wget|python|axios|node-fetch/i;
const OUTBOUND = ['out:courses', 'out:learning', 'out:practice', 'out:diagnosis'];

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ enabled: false, views: {} });
  const { results } = await withTables(env.DB, () =>
    env.DB.prepare("SELECT path, n FROM totals WHERE path LIKE '/writing/_%' OR path LIKE '/news/_%'").all());
  return json({ enabled: true, views: Object.fromEntries(results.map((r) => [r.path, r.n])) },
    200, 'public, max-age=60');
}

export async function onRequestPost(context) {
  const res = await count(context);
  if (context.request.headers.get('Origin') === HUB_ORIGIN) res.headers.set('Access-Control-Allow-Origin', HUB_ORIGIN);
  return res;
}

async function count(context) {
  const { request, env } = context;
  if (!env.DB) return json({ enabled: false });
  const origin = request.headers.get('Origin');
  const hub = origin === HUB_ORIGIN;
  if (!hub && origin !== new URL(request.url).origin) return json({ error: 'origin' }, 403);

  let body;
  try { body = JSON.parse((await request.text()).slice(0, 2000)); } catch { return json({ error: 'body' }, 400); }
  const path = typeof body?.path === 'string' ? body.path.normalize('NFC') : '';
  const known = hub ? HUB_KEY.test(path)
    : OUTBOUND.includes(path) || Object.hasOwn(await publicPages(context), path);
  if (!known) return json({ error: 'path' }, 400);   // 없는 주소로 DB가 채워지는 것을 막음

  const keys = [];
  if (!BOT.test(request.headers.get('User-Agent') || 'bot')) {
    if (body.view === true) keys.push(path);
    if (body.visit === true) keys.push(hub ? HUB_VISITORS : VISITORS);
  }

  const day = kstDay();
  const n = await withTables(env.DB, async () => {
    const out = await env.DB.batch([
      ...keys.flatMap((k) => [
        env.DB.prepare('INSERT INTO totals (path, n) VALUES (?1, 1) ON CONFLICT (path) DO UPDATE SET n = n + 1').bind(k),
        env.DB.prepare('INSERT INTO daily (day, path, n) VALUES (?1, ?2, 1) ON CONFLICT (day, path) DO UPDATE SET n = n + 1').bind(day, k),
      ]),
      env.DB.prepare('SELECT n FROM totals WHERE path = ?1').bind(path),
    ]);
    return out.at(-1).results[0]?.n ?? 0;
  });
  return json({ enabled: true, n });
}
