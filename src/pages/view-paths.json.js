// 집계 대상이 되는 실제 공개 주소와 제목 목록 (functions/_lib/counter.js 가 사용)
import { getCollection } from 'astro:content';

export async function GET() {
  const paths = {
    '/': '첫 화면', '/about/': '소개', '/apps/': '행정지원앱', '/books/': '책', '/contact/': '문의',
    '/courses/': '교육과정', '/news/': '공지·소식', '/resources/': '자료실', '/videos/': '영상', '/writing/': '인사이트',
  };
  for (const [name, base] of [['writing', 'writing'], ['notices', 'news'], ['courses', 'courses'], ['resources', 'resources']]) {
    for (const p of await getCollection(name, ({ data }) => !data.draft)) {
      paths[`/${base}/${p.id}/`.normalize('NFC')] = p.data.title;
    }
  }
  return new Response(JSON.stringify(paths), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
