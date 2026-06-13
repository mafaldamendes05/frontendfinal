import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { SlicePipe } from '@angular/common';
import { catchError, forkJoin, of, timeout } from 'rxjs';

@Component({
  selector: 'app-receivers',
  standalone: true,
  imports: [FormsModule, SlicePipe],
  templateUrl: './receivers.component.html',
  styleUrl: './receivers.component.css'
})
export class ReceiversComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);

  loading   = true;
  receivers: any[] = [];
  filtered:  any[] = [];

  filterStatus   = '';
  filterPriority = '';
  search         = '';

  selected: any = null;

  private usersMap    = new Map<string, any>();
  private patientsMap = new Map<string, any>();
  private organsMap   = new Map<string, any>();

  ngOnInit(): void {
    forkJoin({
      receivers: this.http.get<any[]>('/api/receivers').pipe(timeout(8000), catchError(() => of([]))),
      patients:  this.http.get<any[]>('/api/patients').pipe(timeout(8000), catchError(() => of([]))),
      users:     this.http.get<any[]>('/api/users').pipe(timeout(8000), catchError(() => of([]))),
      organs:    this.http.get<any[]>('/api/organs').pipe(timeout(8000), catchError(() => of([]))),
    }).subscribe({
      next: ({ receivers, patients, users, organs }) => {
        users.forEach((u: any)    => this.usersMap.set(u._id, u));
        patients.forEach((p: any) => this.patientsMap.set(p._id, p));
        organs.forEach((o: any)   => this.organsMap.set(o._id, o));

        this.receivers = receivers;
        this.applyFilters();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  applyFilters(): void {
    const q = this.search.toLowerCase();
    this.filtered = this.receivers.filter(r => {
      const name   = this.patientName(r).toLowerCase();
      const organ  = this.organName(r).toLowerCase();
      const matchQ = !q || name.includes(q) || organ.includes(q);
      const matchS = !this.filterStatus   || r.status === this.filterStatus;
      const matchP = !this.filterPriority || String(r.priority) === this.filterPriority;
      return matchQ && matchS && matchP;
    });
  }

  notifTitle   = '';
  notifMessage = '';
  notifSending = false;
  notifSent    = false;
  notifError   = '';

  select(r: any): void {
    this.selected     = r;
    this.notifTitle   = '';
    this.notifMessage = '';
    this.notifSent    = false;
    this.notifError   = '';
  }
  close(): void { this.selected = null; }

  private patientUserId(r: any): string | null {
    const p = r.patient;
    if (!p) return null;
    const pObj  = typeof p === 'string' ? (this.patientsMap.get(p) ?? {}) : p;
    const pFull = this.patientsMap.get(pObj._id) ?? pObj;
    const userId = typeof pFull.user === 'string' ? pFull.user : pFull.user?._id;
    return userId ?? null;
  }

  sendNotification(): void {
    const userId = this.patientUserId(this.selected);
    if (!userId || !this.notifTitle.trim() || !this.notifMessage.trim()) return;
    this.notifSending = true;
    this.notifError   = '';
    this.http.post('/api/notifications', { user: userId, title: this.notifTitle, message: this.notifMessage })
      .pipe(catchError(err => {
        this.notifError   = err.error?.error ?? 'Erro ao enviar notificação.';
        this.notifSending = false;
        this.cdr.detectChanges();
        return of(null);
      }))
      .subscribe(res => {
        this.notifSending = false;
        if (res) { this.notifSent = true; this.notifTitle = ''; this.notifMessage = ''; }
        this.cdr.detectChanges();
      });
  }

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

  private static readonly organMap: Record<string, string> = {
    heart:'Coração', kidney:'Rim', liver:'Fígado', lung:'Pulmão', pancreas:'Pâncreas', cornea:'Córnea'
  };

  organName(r: any): string {
    const o = r.organ;
    if (!o) return '—';
    const m = ReceiversComponent.organMap;
    if (typeof o === 'object') { const n = o.name ?? o.type ?? ''; return m[n.toLowerCase()] ?? n ?? '—'; }
    const found = this.organsMap.get(o);
    const n = found?.name ?? found?.type ?? '';
    return m[n.toLowerCase()] ?? n ?? '—';
  }

  statusLabel(s: string): string {
    return ({ waiting: 'Em Espera', matched: 'Emparelhado', transplanted: 'Transplantado', inactive: 'Inativo' } as any)[s] ?? s;
  }

  statusClass(s: string): string {
    return ({ waiting: 'badge-waiting', matched: 'badge-matched', transplanted: 'badge-transplanted', inactive: 'badge-inactive' } as any)[s] ?? '';
  }

  priorityLabel(p: number): string {
    return ({ 1: 'Urgente', 2: 'Alta', 3: 'Normal' } as any)[p] ?? `P${p}`;
  }

  priorityClass(p: number): string {
    return ({ 1: 'badge-p1', 2: 'badge-p2', 3: 'badge-p3' } as any)[p] ?? '';
  }

  bloodGroup(r: any): string {
    const p = typeof r.patient === 'object' ? r.patient : null;
    return r.bloodGroup ?? p?.bloodGroup ?? '—';
  }

  priority(r: any): number | null {
    // priority is stored in the linked clinical evaluation
    const e = r.clinicalEvaluation;
    if (!e) return null;
    return typeof e === 'object' ? e.priority : null;
  }

  waitingSince(r: any): string {
    const d = r.entryDate ?? r.createdAt;
    if (!d) return '—';
    const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
    return `${days} dia${days !== 1 ? 's' : ''}`;
  }

}
