'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '@/app/lib/api';
import { cn } from '@/app/lib/utils';

interface Progress {
  id: string;
  subjectId: string;
  level: string;
  notes: string | null;
  updatedAt: string;
  subject?: { name: string };
}

interface Grade { id: string; subject: string; unidade: string; value: number; createdAt: string }
interface Subject { id: string; name: string }
interface Enrollment { id: string; subject: Subject }

const UNIDADES: { value: string; label: string }[] = [
  { value: '1', label: '1ª Unidade' },
  { value: '2', label: '2ª Unidade' },
  { value: '3', label: '3ª Unidade' },
  { value: '4', label: '4ª Unidade' },
];

const LEVEL_LABELS: Record<string, string> = {
  iniciante: 'Iniciante', basico: 'Básico', intermediario: 'Intermediário', avancado: 'Avançado',
};
const LEVEL_COLORS: Record<string, string> = {
  iniciante: 'bg-gray-100 text-gray-600',
  basico: 'bg-blue-100 text-blue-700',
  intermediario: 'bg-amber-100 text-amber-700',
  avancado: 'bg-emerald-100 text-emerald-700',
};
const LEVEL_BAR: Record<string, { width: string; color: string }> = {
  iniciante:    { width: 'w-1/4',  color: 'bg-gray-400' },
  basico:       { width: 'w-2/4',  color: 'bg-blue-500' },
  intermediario:{ width: 'w-3/4',  color: 'bg-amber-500' },
  avancado:     { width: 'w-full', color: 'bg-emerald-500' },
};

export default function StudentProgressPage() {
  const [items, setItems] = useState<Progress[]>([]);
  const [loading, setLoading] = useState(true);

  const [studentId, setStudentId] = useState('');
  const [enrolledSubjects, setEnrolledSubjects] = useState<Subject[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loadingGrades, setLoadingGrades] = useState(true);
  const [subjectId, setSubjectId] = useState('');
  const [unidade, setUnidade] = useState('');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [gradeError, setGradeError] = useState('');

  const loadGrades = useCallback(async (id: string) => {
    setLoadingGrades(true);
    try {
      const { data } = await api.get<Grade[]>(`/progress/grades/student/${id}`);
      setGrades(data);
    } finally {
      setLoadingGrades(false);
    }
  }, []);

  useEffect(() => {
    api.get<{ id: string }>('/auth/me').then(({ data }) => {
      setStudentId(data.id);
      api.get<Progress[]>(`/progress/student/${data.id}`)
        .then(({ data }) => setItems(data))
        .catch(() => {})
        .finally(() => setLoading(false));
      api.get<Enrollment[]>(`/enrollments?studentId=${data.id}`)
        .then(({ data }) => setEnrolledSubjects(data.map((e) => e.subject)))
        .catch(() => setEnrolledSubjects([]));
      loadGrades(data.id);
    });
  }, [loadGrades]);

  async function addGrade() {
    if (!studentId || !subjectId || !unidade || !value.trim()) {
      setGradeError('Preencha disciplina, unidade e nota');
      return;
    }
    const num = Number(value.replace(',', '.'));
    if (Number.isNaN(num) || num < 0 || num > 10) {
      setGradeError('Nota inválida — deve ser entre 0 e 10');
      return;
    }
    setSaving(true);
    setGradeError('');
    try {
      await api.post('/progress/grades', { studentId, subjectId, unidade, value: num });
      setSubjectId(''); setUnidade(''); setValue('');
      await loadGrades(studentId);
    } catch (err: any) {
      setGradeError(err.response?.data?.message ?? 'Erro ao registrar nota');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Minha Evolução</h1>
        <p className="mt-1 text-sm text-gray-500">Nível de progresso por disciplina</p>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-gray-900">Minhas notas da escola</h2>
        <p className="mt-1 text-sm text-gray-500">Registre a nota que você tirou na escola regular</p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-gray-500">Disciplina</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              disabled={enrolledSubjects.length === 0 || saving}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400 disabled:opacity-60"
            >
              <option value="">Selecione...</option>
              {enrolledSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="w-full sm:w-40">
            <label className="mb-1 block text-xs font-medium text-gray-500">Unidade</label>
            <select
              value={unidade}
              onChange={(e) => setUnidade(e.target.value)}
              disabled={saving}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400 disabled:opacity-60"
            >
              <option value="">Selecione...</option>
              {UNIDADES.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
            </select>
          </div>
          <div className="w-full sm:w-24">
            <label className="mb-1 block text-xs font-medium text-gray-500">Nota</label>
            <input
              type="text"
              inputMode="decimal"
              value={value}
              disabled={saving}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Ex: 8.5"
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400 disabled:opacity-60"
            />
          </div>
          <button
            onClick={addGrade}
            disabled={saving}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {saving ? 'Salvando...' : 'Adicionar'}
          </button>
        </div>

        {enrolledSubjects.length === 0 && (
          <div className="mt-3 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-700">
            Você não está matriculado em nenhuma disciplina — não é possível registrar notas.
          </div>
        )}

        {gradeError && (
          <div className="mt-3 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600">{gradeError}</div>
        )}

        <div className="mt-4">
          {loadingGrades ? (
            <div className="space-y-2">
              {[1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-gray-100" />)}
            </div>
          ) : grades.length === 0 ? (
            <p className="text-sm text-gray-400">Nenhuma nota registrada ainda.</p>
          ) : (
            <div className="space-y-2">
              {grades.map((g) => (
                <div key={g.id} className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {g.subject} <span className="font-normal text-gray-400">· {UNIDADES.find((u) => u.value === g.unidade)?.label ?? g.unidade}</span>
                    </p>
                    <p className="text-xs text-gray-400">{new Date(g.createdAt).toLocaleDateString('pt-BR')}</p>
                  </div>
                  <span className={cn('rounded-full px-3 py-1 text-sm font-semibold', g.value >= 6 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700')}>
                    {g.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-gray-100" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <p className="text-sm text-gray-500">Nenhum registro de progresso ainda. Seu professor atualizará seu nível após as aulas.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((p) => {
            const bar = LEVEL_BAR[p.level] ?? { width: 'w-1/4', color: 'bg-gray-400' };
            return (
              <div key={p.id} className="rounded-2xl bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-gray-800">
                    {p.subject?.name ?? p.subjectId}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-xs font-medium ${LEVEL_COLORS[p.level] ?? 'bg-gray-100 text-gray-600'}`}>
                    {LEVEL_LABELS[p.level] ?? p.level}
                  </span>
                </div>
                <div className="mt-3 h-2 w-full rounded-full bg-gray-100">
                  <div className={`h-2 rounded-full transition-all ${bar.width} ${bar.color}`} />
                </div>
                {p.notes && (
                  <p className="mt-3 text-xs text-gray-500">{p.notes}</p>
                )}
                <p className="mt-2 text-[11px] text-gray-400">
                  Atualizado em {new Date(p.updatedAt).toLocaleDateString('pt-BR')}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
