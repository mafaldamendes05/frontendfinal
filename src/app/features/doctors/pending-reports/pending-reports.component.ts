import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { SlicePipe } from '@angular/common';
import { catchError, forkJoin, of, timeout } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-pending-reports',
  standalone: true,
  imports: [FormsModule, SlicePipe],
  templateUrl: './pending-reports.component.html',
  styleUrl: './pending-reports.component.css'
})
export class PendingReportsComponent implements OnInit {
  private http  = inject(HttpClient);
  private cdr   = inject(ChangeDetectorRef);
  private auth  = inject(AuthService);

  loading  = true;
  saving   = false;
  reports: any[]  = [];
  filtered: any[] = [];
  selected: any   = null;
  doctorId = '';

  filterType   = '';
  filterStatus = '';

  private usersMap       = new Map<string, any>();
  private patientsMap    = new Map<string, any>();
  private techniciansMap = new Map<string, any>();
  private organsMap      = new Map<string, any>();

  ngOnInit(): void {
    forkJoin({
      reports:     this.http.get<any[]>('/api/reports').pipe(timeout(8000), catchError(() => of([]))),
      doctors:     this.http.get<any[]>('/api/doctors').pipe(timeout(8000), catchError(() => of([]))),
      patients:    this.http.get<any[]>('/api/patients').pipe(timeout(8000), catchError(() => of([]))),
      users:       this.http.get<any[]>('/api/users').pipe(timeout(8000), catchError(() => of([]))),
      technicians: this.http.get<any[]>('/api/technicians').pipe(timeout(8000), catchError(() => of([]))),
      organs:      this.http.get<any[]>('/api/organs').pipe(timeout(8000), catchError(() => of([]))),
    }).subscribe({
      next: ({ reports, doctors, patients, users, technicians, organs }) => {
        users.forEach((u: any)       => this.usersMap.set(u._id, u));
        patients.forEach((p: any)    => this.patientsMap.set(p._id, p));
        technicians.forEach((t: any) => this.techniciansMap.set(t._id, t));
        organs.forEach((o: any)      => this.organsMap.set(o._id, o));

        const me = this.auth.user();
        const doc = doctors.find((d: any) => {
          const uid = typeof d.user === 'string' ? d.user : d.user?._id;
          return uid === me?.id;
        });
        this.doctorId = doc?._id ?? (me?.id ?? '');
        this.reports  = reports.filter((r: any) => r.validationStatus === 'pending');
        this.applyFilters();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  applyFilters(): void {
    this.filtered = this.reports.filter(r => {
      const typeMatch   = !this.filterType   || r.reportType === this.filterType;
      const statusMatch = !this.filterStatus || r.clinicalStatus === this.filterStatus;
      return typeMatch && statusMatch;
    });
  }

  select(r: any): void { this.selected = r; }
  close(): void { this.selected = null; }

  validate(status: 'validated' | 'needsMoreExams' | 'rejected', report?: any): void {
    const target = report ?? this.selected;
    if (!target) return;
    this.saving = true;
    this.http.put(`/api/reports/${target._id}/validate`, {
      doctor: this.doctorId,
      status
    }).pipe(catchError(() => of(null))).subscribe(res => {
      this.saving = false;
      if (res) {
        this.reports = this.reports.filter((r: any) => r._id !== target._id);
        if (this.selected?._id === target._id) this.selected = null;
        this.applyFilters();
      }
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

  typeLabel(t: string): string  { return t === 'donor' ? 'Dador' : 'Recetor'; }
  statusLabel(s: string): string {
    return ({ stable: 'Estável', moderate: 'Moderado', critical: 'Crítico' } as any)[s] ?? s;
  }
  val(v: any, unit = ''): string {
    if (v == null || v === '') return '—';
    return unit ? `${v} ${unit}` : String(v);
  }
  seroLabel(v: boolean | undefined): string { return v === true ? 'Positivo' : 'Negativo'; }
}
