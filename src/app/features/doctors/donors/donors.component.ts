import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of, timeout } from 'rxjs';

@Component({
  selector: 'app-donors',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './donors.component.html',
  styleUrl: './donors.component.css'
})
export class DonorsComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);

  loading  = true;
  donors:   any[] = [];
  filtered: any[] = [];

  filterStatus = '';
  search       = '';
  selected: any = null;

  private usersMap    = new Map<string, any>();
  private patientsMap = new Map<string, any>();
  private organsMap   = new Map<string, any>();

  ngOnInit(): void {
    forkJoin({
      donors:   this.http.get<any[]>('/api/donors').pipe(timeout(8000), catchError(() => of([]))),
      patients: this.http.get<any[]>('/api/patients').pipe(timeout(8000), catchError(() => of([]))),
      users:    this.http.get<any[]>('/api/users').pipe(timeout(8000), catchError(() => of([]))),
      organs:   this.http.get<any[]>('/api/organs').pipe(timeout(8000), catchError(() => of([]))),
    }).subscribe({
      next: ({ donors, patients, users, organs }) => {
        users.forEach((u: any)    => this.usersMap.set(u._id, u));
        patients.forEach((p: any) => this.patientsMap.set(p._id, p));
        organs.forEach((o: any)   => this.organsMap.set(o._id, o));

        this.donors = donors;
        this.applyFilters();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  applyFilters(): void {
    const q = this.search.toLowerCase();
    this.filtered = this.donors.filter(d => {
      const name   = this.patientName(d).toLowerCase();
      const organ  = this.organName(d).toLowerCase();
      const matchQ = !q || name.includes(q) || organ.includes(q);
      const matchS = !this.filterStatus || d.status === this.filterStatus;
      return matchQ && matchS;
    });
  }

  notifTitle   = '';
  notifMessage = '';
  notifSending = false;
  notifSent    = false;
  notifError   = '';

  select(d: any): void {
    this.selected     = d;
    this.notifTitle   = '';
    this.notifMessage = '';
    this.notifSent    = false;
    this.notifError   = '';
  }
  close(): void { this.selected = null; }

  private patientUserId(d: any): string | null {
    const p = d.patient;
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

  patientName(d: any): string {
    const p = d.patient;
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

  organName(d: any): string {
    const o = d.organ;
    if (!o) return '—';
    const m = DonorsComponent.organMap;
    if (typeof o === 'object') { const n = o.name ?? o.type ?? ''; return m[n.toLowerCase()] ?? n ?? '—'; }
    const found = this.organsMap.get(o);
    const n = found?.name ?? found?.type ?? '';
    return m[n.toLowerCase()] ?? n ?? '—';
  }

  statusLabel(s: string): string {
    return ({ active: 'Ativo', matched: 'Emparelhado', donated: 'Doado', inactive: 'Inativo' } as any)[s] ?? s;
  }

  statusClass(s: string): string {
    return ({ active: 'badge-active', matched: 'badge-matched', donated: 'badge-donated', inactive: 'badge-inactive' } as any)[s] ?? '';
  }

  bloodGroup(d: any): string {
    const p = typeof d.patient === 'object' ? d.patient : null;
    return d.bloodGroup ?? p?.bloodGroup ?? '—';
  }

  entryDate(d: any): string {
    const date = d.entryDate ?? d.createdAt;
    return date ? (date as string).slice(0, 10) : '—';
  }

  donorSince(d: any): string {
    const date = d.entryDate ?? d.createdAt;
    if (!date) return '—';
    const days = Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
    return `${days} dia${days !== 1 ? 's' : ''}`;
  }

}
