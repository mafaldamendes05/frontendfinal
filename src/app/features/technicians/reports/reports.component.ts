import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { SlicePipe } from '@angular/common';
import { Router } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [FormsModule, SlicePipe],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.css'
})
export class ReportsComponent implements OnInit {
  private http   = inject(HttpClient);
  private cdr    = inject(ChangeDetectorRef);
  private router = inject(Router);
  private auth   = inject(AuthService);

  reports: any[] = [];
  patients: any[] = [];
  organs: any[] = [];
  users: any[] = [];
  loading = true;
  search = '';
  filterStatus = '';
  selected: any = null;
  confirmDeleteId: string | null = null;

  ngOnInit(): void {
    forkJoin({
      reports:  this.http.get<any[]>('/api/reports').pipe(catchError(() => of([]))),
      patients: this.http.get<any[]>('/api/patients').pipe(catchError(() => of([]))),
      users:    this.http.get<any[]>('/api/users').pipe(catchError(() => of([]))),
      organs:   this.http.get<any[]>('/api/organs').pipe(catchError(() => of([])))
    }).subscribe({
      next: ({ reports, patients, users, organs }) => {
        this.organs = organs;
        this.users  = users;
        this.patients = patients.length
          ? patients
          : users.filter((u: any) => u.type === 'patient').map((u: any) => ({
              _id: u._id, processNumber: u.processNumber ?? '—',
              bloodGroup: u.bloodGroup ?? '—', rhFactor: u.rhFactor ?? '—', user: u
            }));
        this.reports = [...reports].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  get filtered(): any[] {
    return this.reports.filter(r => {
      const name = this.getPatientName(r.patient);
      const matchSearch = !this.search.trim() ||
        name.toLowerCase().includes(this.search.toLowerCase()) ||
        (r.validationStatus ?? '').toLowerCase().includes(this.search.toLowerCase()) ||
        (r.reportType ?? '').toLowerCase().includes(this.search.toLowerCase());
      const matchStatus = !this.filterStatus || r.validationStatus === this.filterStatus;
      return matchSearch && matchStatus;
    });
  }

  select(report: any): void {
    this.selected = this.selected?._id === report._id ? null : report;
    this.confirmDeleteId = null;
  }

  editReport(report: any): void {
    localStorage.setItem('transplant.editReport', JSON.stringify(report));
    this.router.navigate(['/new-report']);
  }

  askDelete(id: string): void {
    this.confirmDeleteId = id;
  }

  cancelDelete(): void {
    this.confirmDeleteId = null;
  }

  confirmDelete(id: string): void {
    this.http.delete(`/api/reports/${id}`).subscribe({
      next: () => {
        this.reports = this.reports.filter(r => r._id !== id);
        if (this.selected?._id === id) this.selected = null;
        this.confirmDeleteId = null;
        this.cdr.detectChanges();
      },
      error: () => {
        this.confirmDeleteId = null;
        this.cdr.detectChanges();
      }
    });
  }

  getPatientName(patientRef: any): string {
    if (!patientRef) return 'Desconhecido';
    const id = typeof patientRef === 'string' ? patientRef : patientRef._id;
    const p = this.patients.find(pt => pt._id === id);
    if (!p) return 'Desconhecido';
    return typeof p.user === 'object' ? (p.user?.name ?? 'Paciente') : 'Paciente';
  }

  getOrganName(organRef: any): string {
    if (!organRef) return '—';
    const id = typeof organRef === 'string' ? organRef : organRef._id;
    const o = this.organs.find(org => org._id === id);
    return o?.name ?? o?.type ?? '—';
  }

  statusLabel(s: string): string {
    const m: Record<string, string> = {
      pending: 'Pendente', validated: 'Validado',
      needsMoreExams: 'Mais exames', rejected: 'Rejeitado'
    };
    return m[s] ?? s;
  }

  clinicalLabel(s: string): string {
    const m: Record<string, string> = { stable: 'Estável', moderate: 'Moderado', critical: 'Crítico' };
    return m[s] ?? s;
  }

  rhLabel(rh: string): string {
    return rh === 'positive' ? '+' : rh === 'negative' ? '−' : '';
  }

  exportXml(): void {
    if (!this.selected) return;
    this.http.get(`/api/xml/reports/${this.selected._id}`, { responseType: 'text' })
      .pipe(catchError(() => of(null)))
      .subscribe(xml => {
        if (!xml) return;
        const blob = new Blob([xml], { type: 'application/xml' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href     = url;
        a.download = `relatorio_${this.selected._id}.xml`;
        a.click();
        URL.revokeObjectURL(url);
      });
  }

  printPdf(): void {
    const r = this.selected;
    if (!r) return;

    const currentUser  = this.auth.user();
    const techUser     = this.users.find((u: any) => u._id === currentUser?.id || u.email === currentUser?.name);
    const techName     = techUser?.name ?? currentUser?.name ?? 'Técnico';
    const techEmployee = techUser?.employeeNumber ? `Nº ${techUser.employeeNumber}` : '';

    const patientName = this.getPatientName(r.patient);
    const organ       = this.getOrganName(r.organ);
    const date        = r.createdAt ? r.createdAt.slice(0, 10) : '—';
    const id          = r._id ?? '—';

    const vs   = r.vitalSigns ?? {};
    const lab  = r.labValues  ?? {};
    const sero = r.serology   ?? {};

    // Sempre mostra a linha, com '—' se o valor não existir
    const row = (label: string, val: any, unit = '') => {
      const unitSpan = unit ? ` <span class="unit">${unit}</span>` : '';
      const display  = (val != null && val !== '') ? `${val}${unitSpan}` : '<span class="empty">—</span>';
      return `<tr><td class="lbl">${label}</td><td>${display}</td></tr>`;
    };

    const seroRow = (label: string, val: boolean | undefined) => {
      const isPos = val === true;
      return `<tr class="${isPos ? 'pos' : 'neg'}"><td class="lbl">${label}</td><td><span class="sero-badge">${isPos ? '● Positivo' : '○ Negativo'}</span></td></tr>`;
    };

    const html = `<!DOCTYPE html>
<html lang="pt">
<head>
<meta charset="UTF-8"/>
<title>Relatório Clínico — ${patientName}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Arial', sans-serif; font-size: 11px; color: #1a1a2e; background: white; padding: 30px 40px; }

  /* HEADER */
  .doc-header { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #c2185b; padding-bottom: 14px; margin-bottom: 20px; }
  .hospital-name { font-size: 20px; font-weight: 800; color: #c2185b; letter-spacing: 1px; }
  .hospital-sub  { font-size: 10px; color: #666; margin-top: 2px; }
  .doc-title-block { text-align: right; }
  .doc-title { font-size: 14px; font-weight: 700; color: #1a1a2e; }
  .doc-meta { font-size: 9px; color: #888; margin-top: 3px; }
  .doc-id   { font-size: 9px; color: #c2185b; font-weight: 600; margin-top: 2px; }

  /* STATUS BAR */
  .status-bar { display: flex; gap: 12px; background: #f8f9fa; border: 1px solid #e0e0e0; border-radius: 6px; padding: 10px 14px; margin-bottom: 20px; }
  .status-item { display: flex; flex-direction: column; gap: 2px; }
  .status-label { font-size: 8px; text-transform: uppercase; letter-spacing: 0.5px; color: #888; font-weight: 700; }
  .status-value { font-size: 11px; font-weight: 700; }
  .val-stable   { color: #2e7d32; } .val-moderate { color: #f57f17; } .val-critical { color: #c62828; }
  .val-pending  { color: #f57f17; } .val-validated { color: #2e7d32; }
  .val-needsMoreExams { color: #1565c0; } .val-rejected { color: #c62828; }
  .sep { border-left: 1px solid #ddd; margin: 0 4px; }

  /* PATIENT BOX */
  .patient-box { background: #fff3f8; border: 1px solid #f48fb1; border-radius: 6px; padding: 12px 16px; margin-bottom: 20px; display: flex; gap: 40px; }
  .patient-field { display: flex; flex-direction: column; gap: 2px; }
  .pf-label { font-size: 8px; text-transform: uppercase; letter-spacing: 0.5px; color: #c2185b; font-weight: 700; }
  .pf-value { font-size: 12px; font-weight: 700; color: #1a1a2e; }

  /* SECTIONS */
  .section { margin-bottom: 18px; }
  .section-title { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; color: #c2185b; border-bottom: 1px solid #f48fb1; padding-bottom: 4px; margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; }
  table tr { border-bottom: 1px solid #f0f0f0; }
  table tr:last-child { border-bottom: none; }
  td { padding: 5px 8px; vertical-align: middle; }
  td.lbl { font-weight: 600; color: #555; width: 42%; font-size: 10px; }
  .unit { color: #888; font-size: 9px; }

  /* SEROLOGY */
  .pos td { background: #fff8f8; }
  .neg td { background: #f8fff8; }
  .sero-badge { font-size: 10px; font-weight: 700; }
  .pos .sero-badge { color: #c62828; }
  .neg .sero-badge { color: #2e7d32; }

  /* NOTES */
  .notes-box { background: #fffde7; border: 1px solid #fff176; border-radius: 6px; padding: 10px 14px; font-size: 10px; line-height: 1.6; color: #333; }

  /* 2-COLUMN GRID */
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }

  /* TECH BOX */
  .tech-box { display: flex; align-items: center; gap: 10px; background: #f0f4ff; border: 1px solid #c7d2fe; border-radius: 6px; padding: 8px 14px; margin-bottom: 16px; font-size: 10px; }
  .tech-label { color: #4338ca; font-weight: 700; text-transform: uppercase; font-size: 8px; letter-spacing: 0.5px; }
  .tech-name  { font-weight: 700; color: #1a1a2e; font-size: 12px; }
  .tech-emp   { color: #666; font-size: 10px; padding-left: 6px; border-left: 1px solid #c7d2fe; margin-left: 4px; }

  /* EMPTY PLACEHOLDER */
  .empty { color: #bbb; font-style: italic; }

  /* FOOTER */
  .doc-footer { margin-top: 30px; border-top: 1px solid #ddd; padding-top: 16px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 9px; color: #888; }
  .sig-block { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .sig-line { border-top: 1px solid #333; width: 220px; padding-top: 4px; text-align: center; font-size: 9px; color: #444; }
  .sig-name { font-weight: 700; color: #1a1a2e; font-size: 10px; }
</style>
</head>
<body>

<!-- HEADER -->
<div class="doc-header">
  <div>
    <div class="hospital-name">♥ TransplantMatch</div>
    <div class="hospital-sub">Sistema de Gestão de Transplantações Hospitalares</div>
  </div>
  <div class="doc-title-block">
    <div class="doc-title">RELATÓRIO CLÍNICO HOSPITALAR</div>
    <div class="doc-meta">Data de emissão: ${date}</div>
    <div class="doc-id">Ref.: #${id.slice(-8).toUpperCase()}</div>
  </div>
</div>

<!-- TECHNICIAN BOX -->
<div class="tech-box">
  <span class="tech-label">Técnico responsável:</span>
  <span class="tech-name">${techName}</span>
  ${techEmployee ? `<span class="tech-emp">${techEmployee}</span>` : ''}
</div>

<!-- PATIENT BOX -->
<div class="patient-box">
  <div class="patient-field">
    <span class="pf-label">Paciente</span>
    <span class="pf-value">${patientName}</span>
  </div>
  <div class="patient-field">
    <span class="pf-label">Tipo de relatório</span>
    <span class="pf-value">${r.reportType === 'donor' ? 'Dador' : 'Recetor'}</span>
  </div>
  ${organ !== '—' ? `<div class="patient-field"><span class="pf-label">Órgão</span><span class="pf-value">${organ}</span></div>` : ''}
  <div class="patient-field">
    <span class="pf-label">Data do registo</span>
    <span class="pf-value">${date}</span>
  </div>
</div>

<!-- STATUS BAR -->
<div class="status-bar">
  <div class="status-item">
    <span class="status-label">Estado Clínico</span>
    <span class="status-value val-${r.clinicalStatus}">${this.clinicalLabel(r.clinicalStatus)}</span>
  </div>
  <div class="sep"></div>
  <div class="status-item">
    <span class="status-label">Estado de Validação</span>
    <span class="status-value val-${r.validationStatus}">${this.statusLabel(r.validationStatus)}</span>
  </div>
</div>

<div class="two-col">

<!-- SINAIS VITAIS -->
<div class="section">
  <div class="section-title">Sinais Vitais</div>
  <table>
    ${row('Pressão Arterial', vs.bloodPressure, 'mmHg')}
    ${row('Freq. Cardíaca', vs.heartRate, 'bpm')}
    ${row('Freq. Respiratória', vs.respiratoryRate, 'rpm')}
    ${row('Temperatura', vs.temperature, '°C')}
    ${row('Peso', vs.weight, 'kg')}
    ${row('Altura', vs.height, 'cm')}
  </table>
</div>

<!-- VALORES LABORATORIAIS -->
<div class="section">
  <div class="section-title">Valores Laboratoriais</div>
  <table>
    ${row('Creatinina', lab.creatinine, 'mg/dL')}
    ${row('Hemoglobina', lab.hemoglobin, 'g/dL')}
    ${row('Plaquetas', lab.platelets, '×10³/µL')}
    ${row('Leucócitos', lab.leucocytes, '×10³/µL')}
    ${row('Sódio', lab.sodium, 'mEq/L')}
    ${row('Potássio', lab.potassium, 'mEq/L')}
    ${row('ALT', lab.alt, 'U/L')}
    ${row('AST', lab.ast, 'U/L')}
    ${row('Bilirrubina', lab.bilirubin, 'mg/dL')}
  </table>
</div>

</div>

<!-- SEROLOGIAS -->
<div class="section">
  <div class="section-title">Resultados Serológicos</div>
  <table>
    <tr><td class="lbl" style="font-weight:700;font-size:9px;text-transform:uppercase;color:#888">Agente</td><td style="font-weight:700;font-size:9px;text-transform:uppercase;color:#888">Resultado</td></tr>
    ${seroRow('HIV', sero.hiv)}
    ${seroRow('Hepatite B (HBsAg)', sero.hepatitisB)}
    ${seroRow('Hepatite C (Anti-HCV)', sero.hepatitisC)}
    ${seroRow('CMV (Citomegalovírus)', sero.cmv)}
    ${seroRow('EBV (Vírus Epstein-Barr)', sero.ebv)}
    ${seroRow('Toxoplasmose', sero.toxoplasmosis)}
  </table>
</div>

<!-- NOTAS -->
${r.notes ? `
<div class="section">
  <div class="section-title">Notas Clínicas</div>
  <div class="notes-box">${r.notes}</div>
</div>` : ''}

<!-- FOOTER -->
<div class="doc-footer">
  <div>
    <div>Documento gerado por TransplantMatch</div>
    <div style="margin-top:2px">Uso clínico interno — não substituí avaliação médica</div>
  </div>
  <div class="sig-block">
    <div class="sig-name">${techName}</div>
    <div class="sig-line">Assinatura do Técnico Responsável</div>
    ${techEmployee ? `<div style="font-size:9px;color:#666">${techEmployee}</div>` : ''}
  </div>
</div>

</body>
</html>`;

    const win = window.open('', '_blank', 'width=850,height=1100');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => { win.print(); }, 600);
    }
  }
}
