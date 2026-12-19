'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '@/app/lib/api';
import { cn } from '@/app/lib/utils';

interface Student { id: string; name: string; email: string }
interface Author  { id: string; name: string; role: string }
interface Report   { id: string; year: number; content: string; createdAt: string; author?: Author }

const CURRENT_YEAR = new Date().getFullYear();

export default function AnnualReportsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');

  const [selected, setSelected] = useState<Student | null>(null);
  const [reports, setReports]   = useState<Report[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);

  const [year, setYear]       = useState(String(CURRENT_YEAR));
  const [content, setContent] = useState('');
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [mobileView, setMobileView] = useState<'list' | 'reports'>('list');

  useEffect(() => {
    api.get<Student[]>('/auth/users?role=student')
      .then(({ data }) => setStudents(data))
      .finally(() => setLoading(false));
  }, []);

  const loadReports = useCallback(async (studentId: string) => {
    setLoadingReports(true);
    try {
      const { data } = await api.get<Report[]>(`/progress/annual-reports/student/${studentId}`);
      setReports(data);
    } finally {
      setLoadingReports(false);
    }
  }, []);

  function selectStudent(student: Student) {
    setSelected(student);
    setError('');
    setYear(String(CURRENT_YEAR)); setContent('');
    loadReports(student.id);
    setMobileView('reports');
  }

  async function addReport() {
    if (!selected || !year.trim() || content.trim().length < 10) {
      setError('Preencha o ano e um texto com pelo menos 10 caracteres');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.post('/progress/annual-reports', { studentId: selected.id, year: Number(year), content: content.trim() });
      setContent('');
      await loadReports(selected.id);
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Erro ao registrar relatório');
    } finally {
      setSaving(false);
    }
  }

  async function removeReport(id: string) {
    if (!selected || !confirm('Excluir este relatório?')) return;
    setDeletingId(id);
    try {
      await api.delete(`/progress/annual-reports/${id}`);
      await loadReports(selected.id);
    } finally {
      setDeletingId(null);
    }
  }

  const filtered = students.filter((s) =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    s.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Relatório Anual</h1>
        <p className="mt-1 text-sm text-gray-500">Texto livre sobre o desempenho geral do aluno ao longo do ano — visível para o responsável na tela de Evolução</p>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row" style={{ minHeight: '70vh' }}>
        {/* Painel esquerdo — lista de alunos */}
        <div className={`flex flex-col rounded-2xl bg-white shadow-sm lg:w-72 lg:shrink-0 ${mobileView === 'reports' ? 'hidden lg:flex' : 'flex'}`}>
          <div className="border-b border-gray-100 p-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar aluno..."
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400"
            />
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="space-y-2 p-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-gray-100" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <p className="p-4 text-center text-sm text-gray-400">
                {search ? 'Nenhum aluno encontrado.' : 'Nenhum aluno cadastrado.'}
              </p>
            ) : (
              filtered.map((student) => (
                <button
                  key={student.id}
                  onClick={() => selectStudent(student)}
                  className={cn(
                    'flex w-full flex-col items-start border-b border-gray-50 px-4 py-3 text-left transition-colors hover:bg-brand-50',
                    selected?.id === student.id && 'bg-brand-50 border-l-4 border-l-brand-600',
                  )}
                >
                  <span className="text-sm font-medium text-gray-900">{student.name}</span>
                  <span className="text-xs text-gray-400">{student.email}</span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Painel direito — formulário + histórico */}
        <div className={`flex-1 rounded-2xl bg-white shadow-sm ${mobileView === 'list' ? 'hidden lg:block' : 'block'}`}>
          {!selected ? (
            <div className="flex h-full items-center justify-center text-gray-400">
              <div className="text-center">
                <div className="text-4xl">👈</div>
                <p className="mt-2 text-sm">Selecione um aluno para escrever um relatório</p>
              </div>
            </div>
          ) : (
            <div className="p-4 lg:p-6">
              <div className="mb-5 flex items-center gap-3">
                <button
                  onClick={() => setMobileView('list')}
                  className="shrink-0 rounded-lg border border-gray-200 p-1.5 text-gray-500 hover:bg-gray-50 lg:hidden"
                  aria-label="Voltar"
                >
                  ←
                </button>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-gray-900">{selected.name}</h2>
                  <p className="truncate text-sm text-gray-400">{selected.email}</p>
                </div>
              </div>

              <div className="mb-6 space-y-3">
                <div className="flex items-end gap-3">
                  <div className="w-28">
                    <label className="mb-1 block text-xs font-medium text-gray-500">Ano</label>
                    <input
                      type="number"
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-500">Relatório</label>
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={4}
                    placeholder="Como o aluno foi ao longo do ano, pontos fortes, o que precisa de mais atenção..."
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400"
                  />
                </div>
                <button
                  onClick={addReport}
                  disabled={saving}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {saving ? 'Salvando...' : 'Adicionar relatório'}
                </button>
              </div>

              {error && (
                <div className="mb-4 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600">
                  {error}
                </div>
              )}

              {loadingReports ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-gray-100" />)}
                </div>
              ) : reports.length === 0 ? (
                <p className="text-sm text-gray-400">Nenhum relatório registrado ainda.</p>
              ) : (
                <div className="space-y-3">
                  {reports.map((r) => (
                    <div key={r.id} className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-gray-900">{r.year}</p>
                          <p className="text-xs text-gray-400">
                            {r.author?.name ?? '—'} · {new Date(r.createdAt).toLocaleDateString('pt-BR')}
                          </p>
                        </div>
                        <button
                          onClick={() => removeReport(r.id)}
                          disabled={deletingId === r.id}
                          className="shrink-0 text-xs font-medium text-red-500 hover:text-red-600 disabled:opacity-60"
                        >
                          {deletingId === r.id ? '...' : 'Excluir'}
                        </button>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{r.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
