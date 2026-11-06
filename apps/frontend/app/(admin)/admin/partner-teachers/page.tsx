'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '@/app/lib/api';

interface Subject { id: string; name: string; color: string }
interface PartnerTeacher {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  valuePerClass: number;
  active: boolean;
  subjects: Subject[];
}
interface ReportRow { partnerTeacherId: string; name: string; sessionsCount: number; totalValue: number }

const emptyForm = { name: '', email: '', phone: '', notes: '', valuePerClass: '', subjectIds: [] as string[] };

export default function PartnerTeachersPage() {
  const [partners, setPartners] = useState<PartnerTeacher[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [sessionForm, setSessionForm] = useState<{ partnerId: string; classDate: string; subjectId: string; notes: string } | null>(null);
  const [sessionSaving, setSessionSaving] = useState(false);

  const now = new Date();
  const [reportYear, setReportYear] = useState(now.getFullYear());
  const [reportMonth, setReportMonth] = useState(now.getMonth() + 1);
  const [report, setReport] = useState<ReportRow[]>([]);
  const [loadingReport, setLoadingReport] = useState(false);

  const loadPartners = useCallback(() => {
    api.get<PartnerTeacher[]>('/partner-teachers').then(({ data }) => setPartners(data)).finally(() => setLoading(false));
  }, []);

  const loadReport = useCallback((year: number, month: number) => {
    setLoadingReport(true);
    api.get<ReportRow[]>(`/partner-teachers/report?year=${year}&month=${month}`)
      .then(({ data }) => setReport(data))
      .finally(() => setLoadingReport(false));
  }, []);

  useEffect(() => {
    loadPartners();
    api.get<Subject[]>('/subjects').then(({ data }) => setSubjects(data));
  }, [loadPartners]);

  useEffect(() => {
    loadReport(reportYear, reportMonth);
  }, [reportYear, reportMonth, loadReport]);

  function toggleSubject(id: string) {
    setForm((prev) => ({
      ...prev,
      subjectIds: prev.subjectIds.includes(id) ? prev.subjectIds.filter((s) => s !== id) : [...prev.subjectIds, id],
    }));
  }

  async function createPartner(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.valuePerClass || form.subjectIds.length === 0) {
      setError('Preencha nome, valor por aula e selecione ao menos uma disciplina');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.post('/partner-teachers', {
        name: form.name.trim(),
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        notes: form.notes.trim() || undefined,
        valuePerClass: Number(form.valuePerClass.replace(',', '.')),
        subjectIds: form.subjectIds,
      });
      setForm(emptyForm);
      setShowForm(false);
      loadPartners();
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Erro ao cadastrar professor parceiro');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(partner: PartnerTeacher) {
    await api.patch(`/partner-teachers/${partner.id}`, { active: !partner.active });
    loadPartners();
  }

  async function submitSession(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionForm?.classDate) return;
    setSessionSaving(true);
    try {
      await api.post(`/partner-teachers/${sessionForm.partnerId}/sessions`, {
        classDate: sessionForm.classDate,
        subjectId: sessionForm.subjectId || undefined,
        notes: sessionForm.notes.trim() || undefined,
      });
      setSessionForm(null);
      loadReport(reportYear, reportMonth);
    } catch {
      setError('Erro ao lançar aula');
    } finally {
      setSessionSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Professores Parceiros</h1>
          <p className="mt-1 text-sm text-gray-500">Cadastro de professores externos para aula remota, sem login no sistema</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          + Novo parceiro
        </button>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600">{error}</div>
      )}

      {showForm && (
        <form onSubmit={createPartner} className="rounded-2xl bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold text-gray-700">Novo professor parceiro</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500">Nome</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500">Valor por aula (R$)</label>
              <input inputMode="decimal" value={form.valuePerClass} onChange={(e) => setForm({ ...form, valuePerClass: e.target.value })} placeholder="Ex: 80" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500">E-mail (opcional)</label>
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-500">Telefone (opcional)</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">Observações (opcional)</label>
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">Disciplinas</label>
            <div className="flex flex-wrap gap-2">
              {subjects.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => toggleSubject(s.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    form.subjectIds.includes(s.id) ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {saving ? 'Salvando...' : 'Cadastrar'}
          </button>
        </form>
      )}

      <div className="rounded-2xl bg-white p-6 shadow-sm space-y-3">
        <h2 className="text-sm font-semibold text-gray-700">Parceiros cadastrados</h2>
        {loading ? (
          <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100" />)}</div>
        ) : partners.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhum professor parceiro cadastrado ainda.</p>
        ) : (
          <div className="space-y-2">
            {partners.map((p) => (
              <div key={p.id} className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {p.name} {!p.active && <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-500">Inativo</span>}
                    </p>
                    <p className="text-xs text-gray-400">
                      {p.subjects.map((s) => s.name).join(', ') || 'sem disciplina'} · R$ {Number(p.valuePerClass).toFixed(2)}/aula
                      {p.email ? ` · ${p.email}` : ''}{p.phone ? ` · ${p.phone}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSessionForm({ partnerId: p.id, classDate: '', subjectId: p.subjects[0]?.id ?? '', notes: '' })}
                      className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-white"
                    >
                      Lançar aula
                    </button>
                    <button
                      onClick={() => toggleActive(p)}
                      className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-white"
                    >
                      {p.active ? 'Desativar' : 'Ativar'}
                    </button>
                  </div>
                </div>

                {sessionForm?.partnerId === p.id && (
                  <form onSubmit={submitSession} className="mt-3 flex flex-wrap items-end gap-3 border-t border-gray-200 pt-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-500">Data da aula</label>
                      <input
                        type="date"
                        required
                        value={sessionForm.classDate}
                        onChange={(e) => setSessionForm({ ...sessionForm, classDate: e.target.value })}
                        className="rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-500">Disciplina</label>
                      <select
                        value={sessionForm.subjectId}
                        onChange={(e) => setSessionForm({ ...sessionForm, subjectId: e.target.value })}
                        className="rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400"
                      >
                        <option value="">—</option>
                        {p.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </div>
                    <div className="flex-1 min-w-[160px]">
                      <label className="mb-1 block text-xs font-medium text-gray-500">Observação (opcional)</label>
                      <input
                        value={sessionForm.notes}
                        onChange={(e) => setSessionForm({ ...sessionForm, notes: e.target.value })}
                        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-400"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={sessionSaving}
                      className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
                    >
                      {sessionSaving ? 'Salvando...' : 'Confirmar'}
                    </button>
                    <button type="button" onClick={() => setSessionForm(null)} className="text-xs font-medium text-gray-500 hover:text-gray-700">
                      Cancelar
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div id="relatorio" className="rounded-2xl bg-white p-6 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-700">Relatório de repasse mensal</h2>
          <div className="flex items-center gap-2">
            <select value={reportMonth} onChange={(e) => setReportMonth(Number(e.target.value))} className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{String(m).padStart(2, '0')}</option>)}
            </select>
            <select value={reportYear} onChange={(e) => setReportYear(Number(e.target.value))} className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm">
              {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>
        {loadingReport ? (
          <div className="h-24 animate-pulse rounded-xl bg-gray-100" />
        ) : report.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhuma aula lançada neste mês.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs text-gray-400">
                  <th className="pb-2">Parceiro</th>
                  <th className="pb-2">Aulas no mês</th>
                  <th className="pb-2">Valor total</th>
                </tr>
              </thead>
              <tbody>
                {report.map((r) => (
                  <tr key={r.partnerTeacherId} className="border-b border-gray-50">
                    <td className="py-2 text-gray-900">{r.name}</td>
                    <td className="py-2 text-gray-600">{r.sessionsCount}</td>
                    <td className="py-2 font-medium text-gray-900">R$ {r.totalValue.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
