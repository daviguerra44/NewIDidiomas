import { AcademyError, academyJson, requireAcademyUser } from '../../../../../academy/index';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ postalCode: string }> };

export async function GET(request: Request, context: Context) {
  try {
    await requireAcademyUser(request, 'admin');
    const { postalCode } = await context.params;
    if (!/^\d{8}$/.test(postalCode)) return academyJson({ error: 'Informe os oito números do CEP.' }, 400);
    const response = await fetch(`https://viacep.com.br/ws/${postalCode}/json/`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('ViaCEP indisponível');
    const result = await response.json() as Record<string, unknown>;
    if (result?.erro === true || result?.erro === 'true') return academyJson({ error: 'CEP não encontrado. Confira os números.' }, 404);
    if (typeof result?.cep !== 'string' || result.cep.replace(/\D/g, '') !== postalCode) throw new Error('Resposta inválida do ViaCEP');
    const value = (key: string, size: number) => typeof result[key] === 'string' ? result[key].trim().slice(0, size) : '';
    return academyJson({ street: value('logradouro', 140), neighborhood: value('bairro', 100), city: value('localidade', 100), state: value('uf', 2) });
  } catch (error) {
    if (error instanceof AcademyError) return academyJson({ error: error.message }, error.status);
    return academyJson({ error: 'A consulta de CEP está indisponível. Você pode preencher o endereço manualmente.' }, 503);
  }
}
