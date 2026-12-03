import { academyBindings, AcademyError, academyJson, assertAcademyOrigin, requireAcademyUser } from '../academy';
import { body, clean, idOk } from './validation';

const fields = {
  postalCode: 12, street: 140, number: 20, addressComplement: 150,
  phone: 32, fatherName: 160, fatherPhone: 32, motherName: 160, motherPhone: 32,
  rg: 30, cpf: 20,
} as const;

function normalizeRecord(values: unknown) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new AcademyError('Revise os dados da ficha cadastral.');
  const source = values as Record<string, unknown>;
  return Object.fromEntries(Object.entries(fields).map(([key, length]) => [key, clean(source[key], length)])) as Record<keyof typeof fields, string>;
}

function cpfDigit(base: string) {
  const firstWeight = 10 - base.length;
  const total = [...base].reduce((sum, digit, index) => sum + Number(digit) * (firstWeight + index), 0);
  return total % 11 % 10;
}

export function personRecord(values: unknown) {
  const details = normalizeRecord(values);
  if (details.postalCode && !/^\d{5}-?\d{3}$/.test(details.postalCode)) throw new AcademyError('Informe um CEP com oito dígitos.');
  if (details.cpf) {
    const cpf = details.cpf.replace(/[.-]/g, '');
    if (!/^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(details.cpf) ||
      /^(\d)\1{10}$/.test(cpf) || cpfDigit(cpf.slice(0, 9)) !== Number(cpf[9]) || cpfDigit(cpf.slice(0, 10)) !== Number(cpf[10])) {
      throw new AcademyError('Informe um CPF válido com onze dígitos.');
    }
    details.cpf = cpf;
  }
  return details;
}

export function recordTable(role: 'student' | 'teacher') {
  return role === 'student'
    ? { table: 'academy_student_records', key: 'student_id' }
    : { table: 'academy_teacher_records', key: 'teacher_id' };
}

type Context = { params: Promise<{ studentId?: string; teacherId?: string }> };

export function personRecordHandlers(role: 'student' | 'teacher') {
  const { table, key } = recordTable(role);
  const target = role === 'student' ? 'studentId' : 'teacherId';
  const missing = role === 'student' ? 'Aluno não encontrado.' : 'Professor não encontrado.';

  async function lookup(request: Request, context: Context) {
    await requireAcademyUser(request, 'admin');
    const id = (await context.params)[target];
    if (!idOk(id)) throw new AcademyError(missing, 404);
    const { db } = academyBindings();
    const person = await db.prepare('SELECT id,name,email FROM academy_users WHERE id=? AND role=?')
      .bind(id, role).first<{ id: string; name: string; email: string }>();
    if (!person) throw new AcademyError(missing, 404);
    return { db, person };
  }
  const failure = (error: unknown) => error instanceof AcademyError
    ? academyJson({ error: error.message }, error.status)
    : academyJson({ error: 'Não foi possível acessar a ficha cadastral.' }, 500);

  return {
    async GET(request: Request, context: Context) {
      try {
        const { db, person } = await lookup(request, context);
        const row = await db.prepare(`SELECT details,revision FROM ${table} WHERE ${key}=?`)
          .bind(person.id).first<{ details: string; revision: number }>();
        return academyJson({ [role]: person, details: normalizeRecord(row ? JSON.parse(row.details) : {}), revision: row?.revision ?? 0 });
      } catch (error) { return failure(error); }
    },
    async PUT(request: Request, context: Context) {
      try {
        assertAcademyOrigin(request);
        const { db, person } = await lookup(request, context);
        const values = await body(request), revision = values.revision;
        if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) throw new AcademyError('Abra a ficha novamente antes de salvar.');
        const details = JSON.stringify(personRecord(values)), now = new Date().toISOString();
        const result = revision === 0
          ? await db.prepare(`INSERT OR IGNORE INTO ${table}(${key},details,revision,updated_at) VALUES(?,?,1,?)`).bind(person.id, details, now).run()
          : await db.prepare(`UPDATE ${table} SET details=?,revision=revision+1,updated_at=? WHERE ${key}=? AND revision=?`).bind(details, now, person.id, revision).run();
        if (!result.meta.changes) throw new AcademyError('Outra alteração foi salva. Abra a ficha novamente para conferir a versão atual.', 409);
        return academyJson({ ok: true, revision: revision + 1 });
      } catch (error) { return failure(error); }
    },
  };
}
