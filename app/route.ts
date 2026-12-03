import html from '../site/index.html?raw';
import staffHtml from '../site/academy.html?raw';

const staff = /<body>([\s\S]*?)<\/body>/.exec(staffHtml)?.[1] || '';
const page = html.replace('<!--myid-staff-template-->', () => '<template id="myid-staff-template">'+staff+'</template>');
export const dynamic = 'force-dynamic';
export function GET() { return new Response(page, {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}}); }
