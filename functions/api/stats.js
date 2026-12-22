// ============================================================
//  /api/stats — 관리자용 방문 통계 (/admin/stats/ 화면이 사용)
//  환경변수 STATS_PASSWORD 가 없으면 열리지 않습니다.
// ============================================================
import { HUB_VISITORS, VISITORS, json, kstDay, publicPages, withTables } from '../_lib/counter.js';

const digest = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

async function same(a, b) {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.STATS_PASSWORD) return json({ error: 'Cloudflare에 STATS_PASSWORD가 설정되지 않았습니다.' }, 503);

  let password;
  try { password = (await request.json()).password; } catch { /* 아래에서 거절 */ }
  if (typeof password !== 'string' || !(await same(password, env.STATS_PASSWORD))) {
    return json({ error: '비밀번호가 맞지 않습니다.' }, 401);
  }
  if (!env.DB) return json({ error: 'Cloudflare에 D1 데이터베이스(DB)가 연결되지 않았습니다.' }, 503);

  const db = env.DB;
  const [days, totals, recent] = await withTables(db, () => db.batch([
    db.prepare(`SELECT day,
        SUM(CASE WHEN path = ?1 THEN n ELSE 0 END) AS visitors,
        SUM(CASE WHEN path = ?3 THEN n ELSE 0 END) AS hubVisitors,
        SUM(CASE WHEN path LIKE '/%' THEN n ELSE 0 END) AS views
      FROM daily WHERE day >= ?2 GROUP BY day`).bind(VISITORS, kstDay(-29), HUB_VISITORS),
    db.prepare('SELECT path, n FROM totals ORDER BY n DESC'),
    db.prepare('SELECT path, SUM(n) AS n FROM daily WHERE day >= ?1 GROUP BY path').bind(kstDay(-6)),
  ]));

  const byDay = Object.fromEntries(days.results.map((r) => [r.day, r]));
  const week = Object.fromEntries(recent.results.map((r) => [r.path, r.n]));
  const titles = await publicPages(context);
  const rows = totals.results.filter((r) => !r.path.startsWith('@'))
    .map((r) => ({ path: r.path, title: titles[r.path] || r.path, total: r.n, week: week[r.path] || 0 }));

  const total = (key) => totals.results.find((r) => r.path === key)?.n ?? 0;

  return json({
    totalVisitors: total(VISITORS),
    totalHubVisitors: total(HUB_VISITORS),
    days: Array.from({ length: 30 }, (_, i) => {
      const day = kstDay(i - 29);
      return { day, visitors: byDay[day]?.visitors ?? 0, hubVisitors: byDay[day]?.hubVisitors ?? 0, views: byDay[day]?.views ?? 0 };
    }),
    pages: rows.filter((r) => r.path.startsWith('/')),
    outbound: rows.filter((r) => r.path.startsWith('out:')),
    hub: rows.filter((r) => r.path.startsWith('hub:')),
  });
}
