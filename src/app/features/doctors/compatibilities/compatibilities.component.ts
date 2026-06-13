import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of, timeout } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-compatibilities',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './compatibilities.component.html',
  styleUrl: './compatibilities.component.css'
})
export class CompatibilitiesComponent implements OnInit {
  private http   = inject(HttpClient);
  private cdr    = inject(ChangeDetectorRef);
  private router = inject(Router);
  private auth   = inject(AuthService);

  loading   = true;
  receivers: any[] = [];
  donors:    any[] = [];
  private doctors: any[] = [];

  private usersMap    = new Map<string, any>();
  private patientsMap = new Map<string, any>();
  private organsMap   = new Map<string, any>();

  // ── Create transplant ──
  txCreating  = false;
  txError     = '';
  txSuccess   = false;

  private get myDoctorId(): string {
    const uid = this.auth.user()?.id;
    return this.doctors.find((d: any) => {
      const duid = typeof d.user === 'object' ? d.user?._id : d.user;
      return duid === uid;
    })?._id ?? '';
  }

  // ── Intelligent panel ──
  smartReceiverId = '';
  smartLoading    = false;
  smartResults:   any[] = [];
  smartError      = '';
  smartDone       = false;

  // ── Manual panel ──
  manualReceiverId = '';
  manualDonorId    = '';
  manualLoading    = false;
  manualResult:    any = null;
  manualError      = '';

  ngOnInit(): void {
    forkJoin({
      receivers: this.http.get<any[]>('/api/receivers').pipe(timeout(8000), catchError(() => of([]))),
      donors:    this.http.get<any[]>('/api/donors').pipe(timeout(8000), catchError(() => of([]))),
      patients:  this.http.get<any[]>('/api/patients').pipe(timeout(8000), catchError(() => of([]))),
      users:     this.http.get<any[]>('/api/users').pipe(timeout(8000), catchError(() => of([]))),
      organs:    this.http.get<any[]>('/api/organs').pipe(timeout(8000), catchError(() => of([]))),
      doctors:   this.http.get<any[]>('/api/doctors').pipe(timeout(8000), catchError(() => of([]))),
    }).subscribe({
      next: ({ receivers, donors, patients, users, organs, doctors }) => {
        users.forEach((u: any)    => this.usersMap.set(u._id, u));
        patients.forEach((p: any) => this.patientsMap.set(p._id, p));
        organs.forEach((o: any)   => this.organsMap.set(o._id, o));
        this.doctors = doctors;

        this.receivers = receivers.filter((r: any) => r.status === 'waiting');
        this.donors    = donors.filter((d: any) => d.status === 'active');

        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  runSmartSearch(): void {
    if (!this.smartReceiverId || !this.donors.length) return;
    this.smartLoading = true;
    this.smartResults = [];
    this.smartError   = '';
    this.smartDone    = false;

    const calls = this.donors.map(d =>
      this.http.post<any>('/api/compatibilities/calculate', {
        donorId: d._id,
        receiverId: this.smartReceiverId
      }).pipe(catchError(() => of(null)))
    );

    forkJoin(calls).subscribe(results => {
      const valid = results
        .filter((r: any) => r && r.score > 0)
        .sort((a: any, b: any) => b.score - a.score)
        .slice(0, 3)
        .map((r: any, i: number) => {
          const donorId = typeof r.donor === 'string' ? r.donor : r.donor?._id;
          r._donorObj = this.donors.find(d => d._id === donorId);
          r._rank = i + 1;
          return r;
        });

      this.smartResults = valid;
      this.smartDone    = true;
      this.smartLoading = false;
      if (!valid.length) this.smartError = 'Nenhum dador compatível encontrado para este recetor.';
      this.cdr.detectChanges();
    });
  }

  goToTransplants(): void { this.router.navigate(['/transplants']); }

  resetSmart(): void {
    this.smartDone    = false;
    this.smartResults = [];
    this.smartError   = '';
    this.txSuccess    = false;
    this.txError      = '';
  }

  runManualCalc(): void {
    if (!this.manualReceiverId || !this.manualDonorId) return;
    this.manualLoading = true;
    this.manualResult  = null;
    this.manualError   = '';

    this.http.post<any>('/api/compatibilities/calculate', {
      donorId: this.manualDonorId,
      receiverId: this.manualReceiverId
    }).pipe(catchError(err => {
      this.manualError = err.error?.error ?? err.error?.message ?? 'Erro ao calcular compatibilidade.';
      return of(null);
    })).subscribe(res => {
      this.manualLoading = false;
      this.manualResult  = res;
      this.cdr.detectChanges();
    });
  }

  resetManual(): void {
    this.manualResult = null;
    this.manualError  = '';
    this.txError      = '';
    this.txSuccess    = false;
  }

  createTransplant(donorId: string, receiverId: string): void {
    const doctorId = this.myDoctorId;
    if (!doctorId) { this.txError = 'Médico não identificado. Certifique-se de que o seu perfil está configurado.'; return; }

    const donor  = this.donors.find(d => d._id === donorId);
    const organId = typeof donor?.organ === 'object' ? donor.organ._id : donor?.organ;
    if (!organId) { this.txError = 'Órgão do dador não encontrado.'; return; }

    this.txCreating = true;
    this.txError    = '';

    this.http.post<any>('/api/transplants', {
      donor: donorId, receiver: receiverId,
      organ: organId, doctor: doctorId,
    }).pipe(catchError(err => {
      this.txError    = err.error?.error ?? err.error?.message ?? 'Erro ao criar transplante.';
      this.txCreating = false;
      this.cdr.detectChanges();
      return of(null);
    })).subscribe(res => {
      this.txCreating = false;
      if (res) { this.txSuccess = true; this.txError = ''; }
      this.cdr.detectChanges();
    });
  }

  patientName(obj: any): string {
    if (!obj) return '—';
    const p = obj.patient;
    if (!p) return '—';
    const pObj  = typeof p === 'string' ? (this.patientsMap.get(p) ?? {}) : p;
    const pFull = this.patientsMap.get(pObj._id) ?? pObj;
    const userId = typeof pFull.user === 'string' ? pFull.user : pFull.user?._id;
    const user   = userId
      ? (this.usersMap.get(userId) ?? (typeof pFull.user === 'object' ? pFull.user : null))
      : (typeof pFull.user === 'object' ? pFull.user : null);
    return user?.name ?? pFull.processNumber ?? '—';
  }

  private static readonly organMap: Record<string, string> = {
    heart:'Coração', kidney:'Rim', liver:'Fígado', lung:'Pulmão', pancreas:'Pâncreas', cornea:'Córnea'
  };

  organName(obj: any): string {
    if (!obj) return '—';
    const o = obj.organ;
    if (!o) return '—';
    const m = CompatibilitiesComponent.organMap;
    if (typeof o === 'object') { const n = o.name ?? o.type ?? ''; return m[n.toLowerCase()] ?? n ?? '—'; }
    const found = this.organsMap.get(o);
    const n = found?.name ?? found?.type ?? '';
    return m[n.toLowerCase()] ?? n ?? '—';
  }

  classificationLabel(c: string): string {
    return ({ excellent: 'Excelente', high: 'Alta', medium: 'Média', low: 'Baixa', incompatible: 'Incompatível' } as any)[c] ?? c;
  }

  classificationClass(c: string): string {
    return ({ excellent: 'cls-excellent', high: 'cls-high', medium: 'cls-medium', low: 'cls-low', incompatible: 'cls-incompatible' } as any)[c] ?? '';
  }

  scoreBarClass(score: number): string {
    if (score >= 70) return 'bar-high';
    if (score >= 50) return 'bar-mid';
    return 'bar-low';
  }

  rankLabel(r: number): string { return ['#1', '#2', '#3'][r - 1] ?? `#${r}`; }
  rankClass(r: number): string { return ['rank-gold', 'rank-silver', 'rank-bronze'][r - 1] ?? ''; }

  translateDetail(d: string): string {
    const map: Record<string, string> = {
      'Compatible blood group':         'Grupo sanguíneo compatível',
      'Incompatible blood group':       'Grupo sanguíneo incompatível',
      'Compatible RH factor':           'Fator RH compatível',
      'Strong HLA match':               'HLA totalmente compatível',
      'Partial HLA match':              'HLA parcialmente compatível',
      'Weak HLA compatibility':         'HLA fraco',
      'Compatible serology':            'Serologia compatível',
      'Serology mismatch':              'Serologia incompatível',
      'Healthy creatinine levels':      'Creatinina normal',
      'Moderate creatinine levels':     'Creatinina moderada',
      'High creatinine levels':         'Creatinina elevada',
      'Strong kidney filtration rate':  'Taxa de filtração renal forte',
      'Moderate kidney filtration rate':'Taxa de filtração renal moderada',
      'Low kidney filtration rate':     'Taxa de filtração renal baixa',
      'Healthy blood pressure':         'Pressão arterial normal',
      'Moderate blood pressure':        'Pressão arterial moderada',
      'High blood pressure':            'Pressão arterial elevada',
      'Healthy bilirubin levels':       'Bilirrubina normal',
      'Moderate bilirubin levels':      'Bilirrubina moderada',
      'High bilirubin levels':          'Bilirrubina elevada',
      'Healthy inflammation levels':    'Inflamação (CRP) normal',
      'Moderate inflammation levels':   'Inflamação (CRP) moderada',
      'High inflammation levels':       'Inflamação (CRP) elevada',
      'Stable clinical status':         'Estado clínico estável',
      'Moderate clinical status':       'Estado clínico moderado',
      'Critical clinical status':       'Estado clínico crítico',
      'Healthy hemoglobin levels':      'Hemoglobina normal',
      'Moderate hemoglobin levels':     'Hemoglobina moderada',
      'Low hemoglobin levels':          'Hemoglobina baixa',
      'Different organ type':           'Tipo de órgão diferente',
    };
    return map[d] ?? d;
  }

  isPositiveDetail(d: string): boolean {
    return ['Compatible', 'Healthy', 'Strong', 'Stable', 'Partial'].some(k => d.includes(k));
  }
}
