import html from '../../site/academy.html?raw';

export const dynamic = 'force-dynamic';
export function GET(request:Request) {
  if(new URL(request.url).searchParams.get('fragment')!=='1')return Response.redirect(new URL('/#/my-id',request.url),302);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
