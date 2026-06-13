import { Component, OnInit, inject, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of, timeout } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-doctor-profile',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './doctor-profile.component.html',
  styleUrl: './doctor-profile.component.css'
})
export class DoctorProfileComponent implements OnInit {
  @ViewChild('photoInput') photoInput!: ElementRef<HTMLInputElement>;

  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);
  private auth = inject(AuthService);

  loading  = true;
  doctorId = '';
  userInfo: any = null;
  photo    = '';

  stats = { validatedReports: 0, pendingReports: 0, totalTransplants: 0, evaluations: 0 };
  recentActivity: any[] = [];

  ngOnInit(): void {
    const me = this.auth.user();
    const photoKey = `transplant.photo.${me?.id}`;
    this.photo = localStorage.getItem(photoKey) ?? '';

    forkJoin({
      users:   this.http.get<any[]>('/api/users').pipe(timeout(8000), catchError(() => of([]))),
      doctors: this.http.get<any[]>('/api/doctors').pipe(timeout(8000), catchError(() => of([]))),
      reports: this.http.get<any[]>('/api/reports').pipe(timeout(8000), catchError(() => of([]))),
      transplants: this.http.get<any[]>('/api/transplants').pipe(timeout(8000), catchError(() => of([]))),
      evals:   this.http.get<any[]>('/api/clinical-evaluations').pipe(timeout(8000), catchError(() => of([]))),
    }).subscribe({
      next: ({ users, doctors, reports, transplants, evals }) => {
        this.userInfo = users.find((u: any) => u._id === me?.id) ?? null;
        const doc = doctors.find((d: any) => {
          const uid = typeof d.user === 'string' ? d.user : d.user?._id;
          return uid === me?.id;
        });
        this.doctorId = doc?._id ?? '';

        const myReports = reports.filter((r: any) => {
          const dId = typeof r.validatedBy === 'object' ? r.validatedBy?._id : r.validatedBy;
          return dId === this.doctorId;
        });
        const myEvals = evals.filter((e: any) => {
          const dId = typeof e.doctor === 'object' ? e.doctor?._id : e.doctor;
          return dId === this.doctorId;
        });

        this.stats = {
          validatedReports: myReports.filter((r: any) => r.validationStatus === 'validated').length,
          pendingReports:   reports.filter((r: any) => r.validationStatus === 'pending').length,
          totalTransplants: transplants.length,
          evaluations:      myEvals.length,
        };

        this.recentActivity = myReports.slice(0, 6).map((r: any) => ({
          label: `Relatório de ${this.patientName(r.patient)} — ${r.validationStatus === 'validated' ? 'Validado' : 'Revisto'}`,
          date: r.updatedAt ?? r.createdAt,
          icon: '📋',
        }));

        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  get displayName(): string {
    return this.userInfo?.name ?? this.auth.user()?.name ?? 'Médico';
  }

  get initials(): string {
    const name = this.displayName;
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }

  get email(): string {
    return this.userInfo?.email ?? '';
  }

  triggerPhotoUpload(): void { this.photoInput.nativeElement.click(); }

  onPhotoSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      this.photo = result;
      const me = this.auth.user();
      if (me?.id) {
        localStorage.setItem(`transplant.photo.${me.id}`, result);
        window.dispatchEvent(new Event('storage'));
      }
      this.cdr.detectChanges();
    };
    reader.readAsDataURL(file);
  }

  removePhoto(): void {
    this.photo = '';
    const me = this.auth.user();
    if (me?.id) localStorage.removeItem(`transplant.photo.${me.id}`);
  }

  patientName(obj: any): string {
    if (!obj) return 'paciente';
    const u = typeof obj.user === 'object' ? obj.user : null;
    return u?.name ?? obj.processNumber ?? 'paciente';
  }

  timeAgo(dateStr: string): string {
    if (!dateStr) return '';
    const diff = Date.now() - new Date(dateStr).getTime();
    const days = Math.floor(diff / 86400000);
    if (days === 0) return 'Hoje';
    if (days === 1) return 'Ontem';
    return `há ${days} dias`;
  }
}
