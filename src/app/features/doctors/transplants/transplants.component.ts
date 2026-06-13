import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of, timeout } from 'rxjs';

@Component({
  selector: 'app-transplants',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './transplants.component.html',
  styleUrl: './transplants.component.css'
})
export class TransplantsComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);

  loading     = true;
  loadError   = '';
  transplants: any[] = [];
  filtered:    any[] = [];

  private patientsMap = new Map<string, any>();
  private usersMap    = new Map<string, any>();

  filterStatus = '';
  search       = '';
  selected: any = null;

  ngOnInit(): void { this.loadTransplants(); }

  loadTransplants(): void {
    this.loading   = true;
    this.loadError = '';

    forkJoin({
      transplants: this.http.get<any[]>('/api/transplants').pipe(timeout(10000), catchError(() => of([]))),
      patients:    this.http.get<any[]>('/api/patients').pipe(timeout(8000),  catchError(() => of([]))),
      users:       this.http.get<any[]>('/api/users').pipe(timeout(8000),     catchError(() => of([]))),
    }).subscribe({
      next: ({ transplants, patients, users }) => {
        patients.forEach((p: any) => this.patientsMap.set(p._id, p));
        users.forEach((u: any)    => this.usersMap.set(u._id, u));

        if (!transplants.length && !patients.length) {
          this.loadError = 'Servidor não responde. Verifique se o backend está a correr.';
        } else {
          this.transplants = transplants.sort((a, b) =>
            new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()
          );
          this.applyFilters();
        }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  applyFilters(): void {
    const q = this.search.toLowerCase();
    this.filtered = this.transplants.filter(t => {
      const receiver = this.receiverName(t).toLowerCase();
      const donor    = this.donorName(t).toLowerCase();
      const matchQ   = !q || receiver.includes(q) || donor.includes(q);
      const matchS   = !this.filterStatus || t.status === this.filterStatus;
      return matchQ && matchS;
    });
  }

  scheduleDateInput = '';
  scheduleLoading   = false;
  completeLoading   = false;
  actionError       = '';
  actionSuccess     = '';

  select(t: any): void {
    this.selected          = t;
    this.scheduleDateInput = t.transplantDate ? (t.transplantDate as string).slice(0, 10) : '';
    this.actionError       = '';
    this.actionSuccess     = '';
  }
  close(): void { this.selected = null; }

  saveDate(): void {
    if (!this.scheduleDateInput || !this.selected) return;
    this.scheduleLoading = true;
    this.actionError     = '';
    this.actionSuccess   = '';

    const isFirstSchedule = !this.selected.transplantDate;

    this.http.put<any>(`/api/transplants/${this.selected._id}`, { transplantDate: this.scheduleDateInput })
      .pipe(catchError(err => {
        const msg = err.error?.error ?? err.error?.message;
        this.actionError = msg ?? (err.status === 0 ? 'Servidor não responde.' : `Erro ${err.status}`);
        this.scheduleLoading = false;
        this.cdr.detectChanges();
        return of(null);
      }))
      .subscribe(res => {
        this.scheduleLoading = false;
        if (res) {
          Object.assign(this.selected, res);
          this.actionSuccess = isFirstSchedule ? 'Cirurgia agendada. Pacientes notificados.' : 'Data atualizada.';
          const idx = this.transplants.findIndex(t => t._id === res._id);
          if (idx !== -1) this.transplants[idx] = res;
          this.applyFilters();
        }
        this.cdr.detectChanges();
      });
  }

  markCompleted(): void {
    if (!this.selected) return;
    this.completeLoading = true;
    this.actionError     = '';
    this.actionSuccess   = '';
    this.http.put<any>(`/api/transplants/${this.selected._id}`, { status: 'completed' })
      .pipe(catchError(err => {
        const msg = err.error?.error ?? err.error?.message;
        this.actionError = msg ?? (err.status === 0 ? 'Servidor não responde.' : `Erro ${err.status}`);
        this.completeLoading = false;
        this.cdr.detectChanges();
        return of(null);
      }))
      .subscribe(res => {
        this.completeLoading = false;
        if (res) {
          Object.assign(this.selected, res);
          this.actionSuccess = 'Transplante concluído. Pacientes notificados.';
          const idx = this.transplants.findIndex(t => t._id === res._id);
          if (idx !== -1) this.transplants[idx] = res;
          this.applyFilters();
        }
        this.cdr.detectChanges();
      });
  }

  // resolve o nome a partir do donor/receiver object (independente do nível de populate)
  private resolvePatientName(donorOrReceiver: any): string {
    if (!donorOrReceiver) return '—';

    // tenta o caminho deep populate: .patient.user.name
    const patient = typeof donorOrReceiver.patient === 'object' && donorOrReceiver.patient
      ? donorOrReceiver.patient
      : this.patientsMap.get(donorOrReceiver.patient);

    if (!patient) return '—';

    const userId = typeof patient.user === 'object' ? patient.user?._id : patient.user;
    const user   = (typeof patient.user === 'object' ? patient.user : null)
                ?? (userId ? this.usersMap.get(userId) : null);

    return user?.name ?? patient.processNumber?.toString() ?? '—';
  }

  receiverName(t: any): string { return this.resolvePatientName(t.receiver); }
  donorName(t: any): string    { return this.resolvePatientName(t.donor); }

  private static readonly organMap: Record<string, string> = {
    heart:'Coração', kidney:'Rim', liver:'Fígado', lung:'Pulmão', pancreas:'Pâncreas', cornea:'Córnea'
  };

  organName(obj: any): string {
    if (!obj) return '—';
    const m = TransplantsComponent.organMap;
    if (typeof obj === 'string') return m[obj.toLowerCase()] ?? obj;
    const n = obj.name ?? obj.type ?? '';
    return m[n.toLowerCase()] ?? n ?? '—';
  }

  dateLabel(t: any): string {
    const d = t.transplantDate ?? t.scheduledDate;
    return d ? (d as string).slice(0, 10) : 'Por agendar';
  }

  statusLabel(s: string): string {
    return ({ scheduled: 'Agendado', completed: 'Realizado', cancelled: 'Cancelado' } as any)[s] ?? s;
  }

  statusClass(s: string): string {
    return ({ scheduled: 'badge-scheduled', completed: 'badge-completed', cancelled: 'badge-cancelled' } as any)[s] ?? 'badge-scheduled';
  }
}
