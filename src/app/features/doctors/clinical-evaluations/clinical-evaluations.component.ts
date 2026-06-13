import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { SlicePipe } from '@angular/common';
import { catchError, forkJoin, of, timeout } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-clinical-evaluations',
  standalone: true,
  imports: [FormsModule, SlicePipe],
  templateUrl: './clinical-evaluations.component.html',
  styleUrl: './clinical-evaluations.component.css'
})
export class ClinicalEvaluationsComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);
  private auth = inject(AuthService);

  loading   = true;
  saving    = false;
  error     = '';

  // Modal state: null | 'eval' | 'create-record'
  modalStep: null | 'eval' | 'create-record' = null;

  validatedReports: any[] = [];
  filteredReports:  any[] = [];
  evaluations:      any[] = [];
  doctorId = '';

  filterType = '';
  search     = '';

  modalReport:  any = null;
  createdEval:  any = null;  // the saved evaluation returned from API

  evalForm = { report: '', patient: '', doctor: '', decision: 'eligible', priority: 1, observations: '' };
  recordForm = { observations: '' };

  private usersMap       = new Map<string, any>();
  private patientsMap    = new Map<string, any>();
  private techniciansMap = new Map<string, any>();
  private organsMap      = new Map<string, any>();
  private evalsSet       = new Set<string>();

  ngOnInit(): void {
    forkJoin({
      reports:     this.http.get<any[]>('/api/reports').pipe(timeout(8000), catchError(() => of([]))),
      patients:    this.http.get<any[]>('/api/patients').pipe(timeout(8000), catchError(() => of([]))),
      users:       this.http.get<any[]>('/api/users').pipe(timeout(8000), catchError(() => of([]))),
      technicians: this.http.get<any[]>('/api/technicians').pipe(timeout(8000), catchError(() => of([]))),
      organs:      this.http.get<any[]>('/api/organs').pipe(timeout(8000), catchError(() => of([]))),
      doctors:     this.http.get<any[]>('/api/doctors').pipe(timeout(8000), catchError(() => of([]))),
      evals:       this.http.get<any[]>('/api/clinical-evaluations').pipe(timeout(8000), catchError(() => of([]))),
    }).subscribe({
      next: ({ reports, patients, users, technicians, organs, doctors, evals }) => {
        users.forEach((u: any)       => this.usersMap.set(u._id, u));
        patients.forEach((p: any)    => this.patientsMap.set(p._id, p));
        technicians.forEach((t: any) => this.techniciansMap.set(t._id, t));
        organs.forEach((o: any)      => this.organsMap.set(o._id, o));

        evals.forEach((e: any) => {
          const rId = typeof e.report === 'string' ? e.report : e.report?._id;
          if (rId) this.evalsSet.add(rId);
        });
        this.evaluations = evals;

        const me = this.auth.user();
        const doc = doctors.find((d: any) => {
          const uid = typeof d.user === 'string' ? d.user : d.user?._id;
          return uid === me?.id;
        });
        this.doctorId = doc?._id ?? '';

        this.validatedReports = reports.filter((r: any) => r.validationStatus === 'validated');
        this.applyFilters();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  applyFilters(): void {
    const q = this.search.toLowerCase();
    this.filteredReports = this.validatedReports.filter(r => {
      const name   = this.patientName(r).toLowerCase();
      const organ  = this.organName(r).toLowerCase();
      const matchQ = !q || name.includes(q) || organ.includes(q);
      const matchT = !this.filterType || r.reportType === this.filterType;
      return matchQ && matchT;
    });
  }

  hasEvaluation(r: any): boolean { return this.evalsSet.has(r._id); }

  openModal(r: any): void {
    this.modalReport = r;
    const patientId = typeof r.patient === 'string' ? r.patient : r.patient?._id;
    this.evalForm = {
      report:       r._id,
      patient:      patientId ?? '',
      doctor:       this.doctorId,
      decision:     'eligible',
      priority:     1,
      observations: '',
    };
    this.recordForm = { observations: '' };
    this.createdEval = null;
    this.error = '';
    this.modalStep = 'eval';
  }

  closeModal(): void {
    this.modalStep = null;
    this.modalReport = null;
    this.createdEval = null;
    this.error = '';
  }

  submitEval(): void {
    this.saving = true;
    this.error = '';

    // Backend rejects priority on donor reports
    const payload: any = { ...this.evalForm };
    if (this.modalReport?.reportType === 'donor') {
      delete payload.priority;
    }

    this.http.post('/api/clinical-evaluations', payload)
      .pipe(catchError(err => {
        console.error('Clinical eval error:', err.status, err.error);
        this.error = err.error?.message ?? err.error?.error ?? (typeof err.error === 'string' ? err.error : null) ?? `Erro ${err.status}: ao guardar a avaliação.`;
        return of(null);
      }))
      .subscribe(res => {
        this.saving = false;
        if (res) {
          this.createdEval = res;
          this.evalsSet.add(this.evalForm.report);
          this.http.get<any[]>('/api/clinical-evaluations').pipe(catchError(() => of([]))).subscribe(data => {
            this.evaluations = data;
            this.cdr.detectChanges();
          });
          // If eligible, show success step (backend already auto-creates donor/receiver)
          if (this.evalForm.decision === 'eligible') {
            this.modalStep = 'create-record';
          } else {
            this.closeModal();
          }
        }
        this.cdr.detectChanges();
      });
  }

  get recordTypeLabel(): string { return this.modalReport?.reportType === 'donor' ? 'Dador' : 'Recetor'; }

  patientName(r: any): string {
    const p = r.patient;
    if (!p) return '—';
    const pObj  = typeof p === 'string' ? (this.patientsMap.get(p) ?? {}) : p;
    const pFull = this.patientsMap.get(pObj._id) ?? pObj;
    const userId = typeof pFull.user === 'string' ? pFull.user : pFull.user?._id;
    const user   = userId
      ? (this.usersMap.get(userId) ?? (typeof pFull.user === 'object' ? pFull.user : null))
      : (typeof pFull.user === 'object' ? pFull.user : null);
    return user?.name ?? pFull.processNumber ?? '—';
  }

  organName(r: any): string {
    const o = r.organ;
    if (!o) return '—';
    if (typeof o === 'object') return o.name ?? o.type ?? '—';
    const found = this.organsMap.get(o);
    return found?.name ?? found?.type ?? '—';
  }

  techName(r: any): string {
    const t = r.technician;
    if (!t) return '—';
    const tObj  = typeof t === 'string' ? (this.techniciansMap.get(t) ?? {}) : t;
    const tFull = this.techniciansMap.get(tObj._id) ?? tObj;
    const userId = typeof tFull.user === 'string' ? tFull.user : tFull.user?._id;
    const user   = userId
      ? (this.usersMap.get(userId) ?? (typeof tFull.user === 'object' ? tFull.user : null))
      : (typeof tFull.user === 'object' ? tFull.user : null);
    return user?.name ?? '—';
  }

  typeLabel(t: string): string { return t === 'donor' ? 'Dador' : 'Recetor'; }
  statusLabel(s: string): string {
    return ({ stable: 'Estável', moderate: 'Moderado', critical: 'Crítico' } as any)[s] ?? s;
  }
}
