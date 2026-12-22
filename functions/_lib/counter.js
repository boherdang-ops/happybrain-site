// 조회수·방문자 집계 공용 함수
// IP, 쿠키, 식별번호는 저장하지 않습니다. 날짜·주소별 합계 숫자만 저장합니다.

export const VISITORS = '@visitors';

// 교육과정·Learning Hub·실무지원·역량진단 사이트 (방문자는 홈페이지와 따로 셉니다)
export const HUB_ORIGIN = 'https://boherdang-ops.github.io';
export const HUB_VISITORS = '@hub-visitors';
export const HUB_KEY = /^hub:(courses|learning|practice|diagnosis|diag-start|diag-done|inquiry|dl:etc|(course|dl):[CP]\d{1,2}|lesson:[01]\d-\d{2}|track:[01]\d)$/;

export const json = (data, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache },
  });

// 한국 시간 기준 날짜 (YYYY-MM-DD)
export const kstDay = (offset = 0) =>
  new Date(Date.now() + 9 * 3600e3 + offset * 86400e3).toISOString().slice(0, 10);

const TABLES = [
  'CREATE TABLE IF NOT EXISTS totals (path TEXT PRIMARY KEY, n INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS daily (day TEXT NOT NULL, path TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, path))',
];

// 표가 아직 없으면 만들고 한 번 더 시도합니다. (DB에 SQL을 직접 넣을 필요 없음)
export async function withTables(db, run) {
  try {
    return await run();
  } catch (e) {
    if (!/no such table/i.test(String(e))) throw e;
    await db.batch(TABLES.map((sql) => db.prepare(sql)));
    return run();
  }
}

// 빌드 때 만들어지는 실제 공개 주소 목록 { 주소: 제목 }
let pages;
export async function publicPages({ request, env }) {
  if (!pages) {
    const res = await env.ASSETS.fetch(new URL('/view-paths.json', request.url));
    if (!res.ok) throw new Error('view-paths.json 없음');
    pages = await res.json();
  }
  return pages;
}
