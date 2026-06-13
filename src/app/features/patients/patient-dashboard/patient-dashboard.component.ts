import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, forkJoin, of, timeout } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-patient-dashboard',
  standalone: true,
  imports: [],
  templateUrl: './patient-dashboard.component.html',
  styleUrl: './patient-dashboard.component.css'
})
export class PatientDashboardComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);
  auth         = inject(AuthService);

  loading       = true;
  patient:       any = null;
  donor:         any = null;
  receiver:      any = null;
  transplant:    any = null;
  evaluation:    any = null;
  notifications: any[] = [];
  private usersMap = new Map<string, any>();

  // ── Role ────────────────────────────────────────────────
  get role(): 'donor' | 'receiver' | 'pending' {
    if (this.donor)    return 'donor';
    if (this.receiver) return 'receiver';
    return 'pending';
  }

  // ── Patient identity ────────────────────────────────────
  get patientName(): string {
    const u = this.patient?.user;
    return (typeof u === 'object' ? u?.name : null) ?? this.auth.user()?.name ?? '—';
  }
  get bloodGroup(): string  { return this.patient?.bloodGroup ?? '—'; }
  get rhFactor(): string    { return this.patient?.rhFactor === 'positive' ? '+' : this.patient?.rhFactor === 'negative' ? '−' : '?'; }
  get processNumber(): string { return this.patient?.processNumber ? `P-${this.patient.processNumber}` : '—'; }

  // ── Organ / timing ──────────────────────────────────────
  get organName(): string {
    const organ = this.donor?.organ ?? this.receiver?.organ;
    if (!organ) return '—';
    const map: Record<string, string> = {
      heart: 'Coração', kidney: 'Rim', liver: 'Fígado',
      lung: 'Pulmão', pancreas: 'Pâncreas', cornea: 'Córnea'
    };
    return map[organ.name?.toLowerCase()] ?? organ.name ?? '—';
  }
  get daysSince(): number {
    const d = this.donor?.entryDate ?? this.receiver?.entryDate;
    if (!d) return 0;
    return Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  }
  get entryDateStr(): string {
    const d = this.donor?.entryDate ?? this.receiver?.entryDate;
    return d ? new Date(d).toLocaleDateString('pt-PT') : '—';
  }

  // ── Status ──────────────────────────────────────────────
  get statusLabel(): string {
    if (this.role === 'receiver') return ({ waiting:'Em Lista de Espera', matched:'Compatibilidade Encontrada', transplanted:'Transplantado', inactive:'Inativo' } as any)[this.receiver?.status] ?? '—';
    if (this.role === 'donor')    return ({ active:'Dador Ativo', matched:'Em Processo de Doação', donated:'Doação Concluída', inactive:'Inativo' } as any)[this.donor?.status] ?? '—';
    return 'Em Avaliação';
  }
  get statusKey(): string {
    if (this.role === 'receiver') return this.receiver?.status ?? 'waiting';
    if (this.role === 'donor')    return this.donor?.status ?? 'active';
    return 'pending';
  }

  // ── Timeline steps ──────────────────────────────────────
  get receiverSteps() {
    const s = this.receiver?.status ?? '';
    const txOk = !!this.transplant && ['scheduled','completed'].includes(this.transplant?.status);
    return [
      { label: 'Avaliação Clínica',          done: true },
      { label: 'Lista de Espera',             done: ['waiting','matched','transplanted'].includes(s) },
      { label: 'Compatibilidade Encontrada',  done: ['matched','transplanted'].includes(s) },
      { label: 'Cirurgia Agendada',           done: txOk || s === 'transplanted' },
      { label: 'Transplantado',               done: s === 'transplanted' },
    ];
  }
  get donorSteps() {
    const s = this.donor?.status ?? '';
    const txOk = !!this.transplant && ['scheduled','completed'].includes(this.transplant?.status);
    return [
      { label: 'Avaliação Clínica', done: true },
      { label: 'Dador Ativo',       done: ['active','matched','donated'].includes(s) },
      { label: 'Match Encontrado',  done: ['matched','donated'].includes(s) },
      { label: 'Cirurgia Agendada', done: txOk || s === 'donated' },
      { label: 'Doação Concluída',  done: s === 'donated' },
    ];
  }
  get currentSteps() { return this.role === 'donor' ? this.donorSteps : this.receiverSteps; }
  get currentStepIndex(): number {
    const i = this.currentSteps.findIndex(s => !s.done);
    return i === -1 ? this.currentSteps.length - 1 : i;
  }

  // ── Evaluation ──────────────────────────────────────────
  get evalDecisionLabel(): string {
    return ({ pending:'Em Análise', eligible:'Elegível', needsMoreExams:'Necessita Mais Exames', notEligible:'Não Elegível' } as any)[this.evaluation?.decision] ?? '—';
  }
  get evalDecisionClass(): string { return this.evaluation?.decision ?? 'pending'; }
  get evalDateStr(): string {
    return this.evaluation?.evaluationDate ? new Date(this.evaluation.evaluationDate).toLocaleDateString('pt-PT') : '—';
  }
  get evalPriority(): number | null { return this.evaluation?.priority ?? null; }
  get evalObservations(): string { return this.evaluation?.observations ?? ''; }

  // ── Contacts ─────────────────────────────────────────────
  get doctorName(): string {
    const doc = this.evaluation?.doctor;
    if (!doc) return '—';
    const uid = typeof doc.user === 'object' ? doc.user?._id : doc.user;
    return this.usersMap.get(uid)?.name ?? (typeof doc.user === 'object' ? doc.user?.name : null) ?? '—';
  }
  get doctorSpecialty(): string { return this.evaluation?.doctor?.specialty ?? ''; }
  get technicianName(): string {
    const report = this.evaluation?.report;
    if (!report) return '—';
    const techDoc = report.technician;
    if (!techDoc) return '—';
    const uid = typeof techDoc.user === 'object' ? techDoc.user?._id : techDoc.user;
    return this.usersMap.get(uid)?.name ?? (typeof techDoc.user === 'object' ? techDoc.user?.name : null) ?? '—';
  }

  // ── Status context ──────────────────────────────────────
  get statusDescription(): string {
    if (this.role === 'receiver') {
      return ({
        waiting:      'Está na lista de espera por um órgão compatível. Será notificado quando houver correspondência.',
        matched:      'Foi encontrada uma compatibilidade. A cirurgia está a ser agendada.',
        transplanted: 'O transplante foi realizado com sucesso. Boa recuperação!',
        inactive:     'O seu processo está atualmente inativo.',
      } as any)[this.receiver?.status] ?? '';
    }
    if (this.role === 'donor') {
      return ({
        active:   'Está registado como dador. Aguarda correspondência com um recetor compatível.',
        matched:  'Foi encontrada correspondência. A cirurgia está a ser agendada.',
        donated:  'A doação foi concluída. Obrigado pelo seu ato solidário.',
        inactive: 'O seu processo está atualmente inativo.',
      } as any)[this.donor?.status] ?? '';
    }
    return 'O seu processo foi registado e está a ser avaliado pelo médico responsável.';
  }
  get statusIcon(): string {
    if (this.role === 'receiver') return ({ waiting:'⏳', matched:'🔗', transplanted:'✅', inactive:'⏸' } as any)[this.receiver?.status] ?? '📋';
    if (this.role === 'donor')    return ({ active:'🫀', matched:'🔗', donated:'✅', inactive:'⏸' } as any)[this.donor?.status] ?? '📋';
    return '🩺';
  }

  // ── Transplant ───────────────────────────────────────────
  get transplantStatusLabel(): string { return ({ pending:'Pendente', scheduled:'Agendado', completed:'Concluído', cancelled:'Cancelado' } as any)[this.transplant?.status] ?? '—'; }
  get transplantDateStr(): string {
    const d = this.transplant?.transplantDate ?? this.transplant?.scheduledDate;
    if (!d) return '';
    return new Date(d).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  get hasSurgeryDate(): boolean { return !!(this.transplant?.transplantDate ?? this.transplant?.scheduledDate); }
  get transplantCreatedStr(): string { return this.transplant?.createdAt ? new Date(this.transplant.createdAt).toLocaleDateString('pt-PT') : '—'; }

  // ── Notifications ────────────────────────────────────────
  get unreadCount(): number { return this.notifications.filter(n => !n.read).length; }

  markRead(n: any): void {
    if (n.read) return;
    n.read = true;
    this.http.put(`/api/notifications/${n._id}/read`, {}).pipe(catchError(() => of(null))).subscribe();
    this.cdr.detectChanges();
  }

  markAllRead(): void {
    this.notifications.forEach(n => n.read = true);
    this.http.put('/api/notifications/read-all', {}).pipe(catchError(() => of(null))).subscribe();
    this.cdr.detectChanges();
  }

  timeAgo(dateStr: string): string {
    const diff  = Date.now() - new Date(dateStr).getTime();
    const mins  = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days  = Math.floor(diff / 86400000);
    if (days > 0)  return `há ${days} dia${days > 1 ? 's' : ''}`;
    if (hours > 0) return `há ${hours} hora${hours > 1 ? 's' : ''}`;
    return `há ${Math.max(1, mins)} min`;
  }

  // ── Load ─────────────────────────────────────────────────
  ngOnInit(): void {
    const me = this.auth.user();
    forkJoin({
      patients:      this.http.get<any[]>('/api/patients').pipe(timeout(8000), catchError(() => of([]))),
      donors:        this.http.get<any[]>('/api/donors').pipe(timeout(8000), catchError(() => of([]))),
      receivers:     this.http.get<any[]>('/api/receivers').pipe(timeout(8000), catchError(() => of([]))),
      transplants:   this.http.get<any[]>('/api/transplants').pipe(timeout(8000), catchError(() => of([]))),
      evaluations:   this.http.get<any[]>('/api/clinical-evaluations').pipe(timeout(8000), catchError(() => of([]))),
      notifications: this.http.get<any[]>('/api/notifications').pipe(timeout(8000), catchError(() => of([]))),
      users:         this.http.get<any[]>('/api/users').pipe(timeout(8000), catchError(() => of([]))),
    }).subscribe({
      next: ({ patients, donors, receivers, transplants, evaluations, notifications, users }) => {
        // Build users map
        users.forEach((u: any) => this.usersMap.set(u._id, u));

        // Find my patient record
        this.patient = patients.find((p: any) => {
          const uid = typeof p.user === 'object' ? p.user?._id : p.user;
          return uid === me?.id;
        }) ?? null;

        if (this.patient) {
          const pid = this.patient._id;

          this.donor = donors.find((d: any) => {
            const dpid = typeof d.patient === 'object' ? d.patient?._id : d.patient;
            return dpid === pid;
          }) ?? null;

          this.receiver = receivers.find((r: any) => {
            const rpid = typeof r.patient === 'object' ? r.patient?._id : r.patient;
            return rpid === pid;
          }) ?? null;

          // Clinical evaluation for this patient
          this.evaluation = evaluations.find((e: any) => {
            const epid = typeof e.patient === 'object' ? e.patient?._id : e.patient;
            return epid === pid;
          }) ?? null;

          // Transplant
          if (this.donor) {
            this.transplant = transplants.find((t: any) => {
              const did = typeof t.donor === 'object' ? t.donor?._id : t.donor;
              return did === this.donor._id;
            }) ?? null;
          } else if (this.receiver) {
            this.transplant = transplants.find((t: any) => {
              const rid = typeof t.receiver === 'object' ? t.receiver?._id : t.receiver;
              return rid === this.receiver._id;
            }) ?? null;
          }
        }

        this.notifications = notifications;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }
}
