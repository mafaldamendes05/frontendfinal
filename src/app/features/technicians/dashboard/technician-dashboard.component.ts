import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-technician-dashboard',
  standalone: true,
  imports: [SlicePipe, FormsModule],
  templateUrl: './technician-dashboard.component.html',
  styleUrl: './technician-dashboard.component.css'
})
export class TechnicianDashboardComponent implements OnInit {

  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);
  authService  = inject(AuthService);

  private notesKey = 'transplant.tech.notes';

  today = new Date().toLocaleDateString('pt-PT', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  stats = {
    totalReports: 0, pendingReports: 0, validatedReports: 0,
    needsMoreExams: 0, rejectedReports: 0, totalPatients: 0,
    stablePatients: 0, moderatePatients: 0, criticalPatients: 0
  };

  recentReports: any[] = [];
  loading = true;
  notes = '';
  notesSaved = false;

  ngOnInit(): void {
    this.notes = localStorage.getItem(this.notesKey) ?? '';
    this.loadData();
  }

  loadData(): void {
    this.loading = true;
    forkJoin({
      reports:  this.http.get<any[]>('/api/reports').pipe(catchError(() => of([]))),
      patients: this.http.get<any[]>('/api/patients').pipe(catchError(() => of([]))),
      users:    this.http.get<any[]>('/api/users').pipe(catchError(() => of([])))
    }).subscribe({
      next: ({ reports, patients, users }) => {
        const totalPatients = patients.length || users.filter((u: any) => u.type === 'patient').length;
        // reatribuir objeto inteiro garante deteção de mudanças pelo Angular
        this.stats = {
          totalReports:     reports.length,
          pendingReports:   reports.filter(r => r.validationStatus === 'pending').length,
          validatedReports: reports.filter(r => r.validationStatus === 'validated').length,
          needsMoreExams:   reports.filter(r => r.validationStatus === 'needsMoreExams').length,
          rejectedReports:  reports.filter(r => r.validationStatus === 'rejected').length,
          stablePatients:   reports.filter(r => r.clinicalStatus === 'stable').length,
          moderatePatients: reports.filter(r => r.clinicalStatus === 'moderate').length,
          criticalPatients: reports.filter(r => r.clinicalStatus === 'critical').length,
          totalPatients
        };
        this.recentReports = [...reports]
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 5);
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  saveNotes(): void {
    localStorage.setItem(this.notesKey, this.notes);
    this.notesSaved = true;
    setTimeout(() => this.notesSaved = false, 2000);
  }

  barWidth(value: number, total: number): string {
    if (!total) return '0%';
    return Math.round((value / total) * 100) + '%';
  }

  donutGradient(): string {
    const total = this.stats.totalReports;
    if (!total) return '#e5e7eb';
    const s = Math.round((this.stats.stablePatients   / total) * 100);
    const m = Math.round((this.stats.moderatePatients / total) * 100);
    return `conic-gradient(#16a34a 0% ${s}%, #f59e0b ${s}% ${s + m}%, #ef4444 ${s + m}% 100%)`;
  }

  statusLabel(s: string): string {
    const map: Record<string, string> = {
      pending: 'Pendente', validated: 'Validado',
      needsMoreExams: 'Mais exames', rejected: 'Rejeitado'
    };
    return map[s] ?? s;
  }

  clinicalLabel(s: string): string {
    const map: Record<string, string> = { stable: 'Estável', moderate: 'Moderado', critical: 'Crítico' };
    return map[s] ?? s;
  }
}
