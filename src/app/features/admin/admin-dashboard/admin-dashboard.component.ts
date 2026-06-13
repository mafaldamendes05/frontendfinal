import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.css'
})
export class AdminDashboardComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);

  loading = true;
  error   = '';
  tab: 'patient' | 'doctor' | 'technician' = 'patient';

  allUsers:  any[] = [];
  search = '';

  // reset password result shown once
  resetResult: { userId: string; password: string; emailFailed?: boolean } | null = null;

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.error   = '';
    this.http.get<any[]>('/api/admin/users').pipe(
      catchError(err => {
        this.error = err.error?.error ?? `Erro ${err.status}`;
        this.loading = false;
        this.cdr.detectChanges();
        return of([]);
      })
    ).subscribe(data => {
      this.allUsers = data;
      this.loading  = false;
      this.cdr.detectChanges();
    });
  }

  get filtered(): any[] {
    const q = this.search.toLowerCase();
    return this.allUsers.filter(u => {
      if (u.type !== this.tab) return false;
      if (!q) return true;
      return (u.name ?? '').toLowerCase().includes(q) || (u.email ?? '').toLowerCase().includes(q);
    });
  }

  isOnline(u: any): boolean {
    if (!u.lastLogin) return false;
    return (Date.now() - new Date(u.lastLogin).getTime()) < 8 * 60 * 60 * 1000;
  }

  lastLoginLabel(u: any): string {
    if (!u.lastLogin) return 'Nunca';
    const d = new Date(u.lastLogin);
    return d.toLocaleDateString('pt-PT') + ' ' + d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  }

  toggle(u: any): void {
    this.resetResult = null;
    this.http.put<any>(`/api/admin/users/${u._id}/toggle`, {}).pipe(
      catchError(err => { alert(err.error?.error ?? 'Erro ao alterar estado.'); return of(null); })
    ).subscribe(res => {
      if (res) { u.active = res.active; this.cdr.detectChanges(); }
    });
  }

  resetPassword(u: any): void {
    if (!confirm(`Redefinir a password de ${u.name}? Uma nova password temporária será gerada e enviada para ${u.email}.`)) return;
    this.resetResult = null;
    this.http.put<any>(`/api/admin/users/${u._id}/reset-password`, {}).pipe(
      catchError(err => { alert(err.error?.error ?? 'Erro ao redefinir password.'); return of(null); })
    ).subscribe(res => {
      if (!res) return;
      this.resetResult = { userId: u._id, password: res.tempPassword };
      this.cdr.detectChanges();

      this.http.post('/api/email/send-credentials', {
        toEmail: u.email,
        toName:  u.name,
        password: res.tempPassword
      }).pipe(
        catchError(() => {
          this.resetResult = { ...this.resetResult!, emailFailed: true };
          this.cdr.detectChanges();
          return of(null);
        })
      ).subscribe(() => this.cdr.detectChanges());
    });
  }

  delete(u: any): void {
    if (!confirm(`Eliminar permanentemente ${u.name} (${u.email})? Esta ação não pode ser desfeita.`)) return;
    this.resetResult = null;
    this.http.delete<any>(`/api/admin/users/${u._id}`).pipe(
      catchError(err => { alert(err.error?.error ?? 'Erro ao eliminar.'); return of(null); })
    ).subscribe(res => {
      if (res) {
        this.allUsers = this.allUsers.filter(x => x._id !== u._id);
        this.cdr.detectChanges();
      }
    });
  }

  typeLabel(t: string): string {
    return ({ patient: 'Paciente', doctor: 'Médico', technician: 'Técnico' } as any)[t] ?? t;
  }

  countByType(t: string): number {
    return this.allUsers.filter(u => u.type === t).length;
  }

  get onlineCount(): number {
    return this.allUsers.filter(u => this.isOnline(u)).length;
  }

  get disabledCount(): number {
    return this.allUsers.filter(u => !u.active).length;
  }

  get newThisMonthCount(): number {
    const start = new Date();
    start.setDate(1); start.setHours(0, 0, 0, 0);
    return this.allUsers.filter(u => u.createdAt && new Date(u.createdAt) >= start).length;
  }
}
