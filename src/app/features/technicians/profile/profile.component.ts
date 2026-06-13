import { Component, OnInit, inject, ChangeDetectorRef, ElementRef, ViewChild } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { SlicePipe } from '@angular/common';
import { catchError, forkJoin, of, timeout } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [SlicePipe],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css'
})
export class ProfileComponent implements OnInit {
  private http  = inject(HttpClient);
  private cdr   = inject(ChangeDetectorRef);
  auth          = inject(AuthService);

  @ViewChild('photoInput') photoInput!: ElementRef<HTMLInputElement>;

  loading    = true;
  photoUrl: string | null = null;

  userInfo: any = null;
  private users: any[] = [];

  stats = {
    total: 0,
    pending: 0,
    validated: 0,
    needsMoreExams: 0,
    rejected: 0,
  };

  recentReports: any[] = [];

  private get photoKey(): string {
    return `transplant.photo.${this.auth.user()?.id ?? 'unknown'}`;
  }

  ngOnInit(): void {
    this.photoUrl = localStorage.getItem(this.photoKey);

    forkJoin({
      reports: this.http.get<any[]>('/api/reports').pipe(timeout(8000), catchError(() => of([]))),
      users:   this.http.get<any[]>('/api/users').pipe(timeout(8000), catchError(() => of([]))),
    }).subscribe({
      next: ({ reports, users }) => {
        const me = this.auth.user();
        this.users    = users;
        this.userInfo = users.find((u: any) => u._id === me?.id) ?? null;

        // Apenas relatórios do técnico actual
        const myReports = reports.filter((r: any) => {
          const tech = r.technician;
          if (!tech) return false;
          const techUserId = typeof tech.user === 'object' ? tech.user?._id : tech.user;
          return techUserId === me?.id || tech._id === me?.id;
        });

        this.stats = {
          total:          myReports.length,
          pending:        myReports.filter((r: any) => r.validationStatus === 'pending').length,
          validated:      myReports.filter((r: any) => r.validationStatus === 'validated').length,
          needsMoreExams: myReports.filter((r: any) => r.validationStatus === 'needsMoreExams').length,
          rejected:       myReports.filter((r: any) => r.validationStatus === 'rejected').length,
        };

        this.recentReports = [...myReports]
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 5);

        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  triggerPhotoUpload(): void {
    this.photoInput.nativeElement.click();
  }

  onPhotoSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      localStorage.setItem(this.photoKey, dataUrl);
      this.photoUrl = dataUrl;
      this.cdr.detectChanges();
    };
    reader.readAsDataURL(file);
  }

  removePhoto(): void {
    localStorage.removeItem(this.photoKey);
    this.photoUrl = null;
    if (this.photoInput?.nativeElement) {
      this.photoInput.nativeElement.value = '';
    }
  }

  get initials(): string {
    const name = this.userInfo?.name ?? this.auth.user()?.name ?? '';
    return name.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase();
  }

  get displayName(): string {
    return this.userInfo?.name ?? this.auth.user()?.name ?? '—';
  }

  get roleLabel(): string {
    const t = this.userInfo?.type ?? this.auth.user()?.type;
    return t === 'technician' ? 'Técnico(a) de Transplantação' : t === 'doctor' ? 'Médico(a)' : '—';
  }

  patientName(r: any): string {
    const p = r.patient;
    if (!p) return '—';
    if (typeof p.user === 'object' && p.user?.name) return p.user.name;
    const userId = typeof p.user === 'string' ? p.user : p.user?._id;
    return this.users.find((u: any) => u._id === userId)?.name ?? '—';
  }

  statusLabel(s: string): string {
    return { pending: 'Pendente', validated: 'Validado', needsMoreExams: 'Mais exames', rejected: 'Rejeitado' }[s] ?? s;
  }

  typeLabel(t: string): string {
    return t === 'donor' ? 'Dador' : 'Recetor';
  }
}
