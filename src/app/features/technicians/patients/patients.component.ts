import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';

@Component({
  selector: 'app-patients',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './patients.component.html',
  styleUrl: './patients.component.css'
})
export class PatientsComponent implements OnInit {

  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);

  patients: any[] = [];
  reports:  any[] = [];
  loading = true;
  search  = '';

  private usersMap = new Map<string, any>();

  ngOnInit(): void {
    forkJoin({
      patients: this.http.get<any[]>('/api/patients').pipe(catchError(() => of([]))),
      users:    this.http.get<any[]>('/api/users').pipe(catchError(() => of([]))),
      reports:  this.http.get<any[]>('/api/reports').pipe(catchError(() => of([])))
    }).subscribe(({ patients, users, reports }) => {
      this.reports = reports;

      // build users map for name resolution
      users.forEach((u: any) => this.usersMap.set(u._id, u));

      // patients from /api/patients — attach user object if user is just an ID
      const patientDocs = patients.map((p: any) => {
        const uid = typeof p.user === 'string' ? p.user : p.user?._id;
        if (uid && typeof p.user === 'string') p.user = this.usersMap.get(uid) ?? p.user;
        return p;
      });
      const patientUserIds = new Set(patientDocs.map((p: any) => {
        const u = p.user;
        return typeof u === 'string' ? u : u?._id;
      }));

      // also include users with type='patient' who don't yet have a patient document
      const extraUsers = users
        .filter((u: any) => u.type === 'patient' && !patientUserIds.has(u._id))
        .map((u: any) => ({
          _id: u._id,
          processNumber: u.processNumber ?? '—',
          bloodGroup: u.bloodGroup ?? '—',
          rhFactor: u.rhFactor ?? '—',
          user: u,
          _userOnly: true
        }));

      this.patients = [...patientDocs, ...extraUsers];
      this.loading = false;
      this.cdr.detectChanges();
    });
  }

  get filtered(): any[] {
    if (!this.search.trim()) return this.patients;
    const q = this.search.toLowerCase();
    return this.patients.filter(p => {
      const name = this.getName(p).toLowerCase();
      return name.includes(q) ||
             String(p.processNumber ?? '').includes(q) ||
             (p.bloodGroup ?? '').toLowerCase().includes(q);
    });
  }

  getName(p: any): string {
    if (typeof p.user === 'object' && p.user?.name) return p.user.name;
    if (typeof p.user === 'string') {
      const u = this.usersMap.get(p.user);
      if (u?.name) return u.name;
    }
    return p.processNumber ?? 'Paciente';
  }

  getReports(patientId: string): any[] {
    return this.reports.filter(r =>
      (typeof r.patient === 'string' ? r.patient : r.patient?._id) === patientId
    );
  }

  validProcess(v: any): string {
    if (v == null) return '—';
    const n = Number(v);
    return isNaN(n) || n <= 0 ? '—' : String(n);
  }

  exportXml(patient: any): void {
    this.http.get(`/api/xml/patients/${patient._id}`, { responseType: 'text' })
      .pipe(catchError(() => of(null)))
      .subscribe(xml => {
        if (!xml) return;
        const blob = new Blob([xml], { type: 'application/xml' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href     = url;
        a.download = `paciente_${patient._id}.xml`;
        a.click();
        URL.revokeObjectURL(url);
      });
  }

  rhLabel(rh: string): string {
    return rh === 'positive' ? '+' : rh === 'negative' ? '−' : '';
  }

  statusLabel(s: string): string {
    const m: Record<string,string> = {
      pending:'Pendente', validated:'Validado',
      needsMoreExams:'Mais exames', rejected:'Rejeitado'
    };
    return m[s] ?? s;
  }
}
