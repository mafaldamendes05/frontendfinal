import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, forkJoin, of, timeout } from 'rxjs';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.css'
})
export class NotificationsComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);

  loading = true;
  notifications: any[] = [];

  ngOnInit(): void {
    forkJoin({
      reports:     this.http.get<any[]>('/api/reports').pipe(timeout(8000), catchError(() => of([]))),
      transplants: this.http.get<any[]>('/api/transplants').pipe(timeout(8000), catchError(() => of([]))),
    }).subscribe({
      next: ({ reports, transplants }) => {
        const items: any[] = [];

        const pending = reports.filter((r: any) => r.validationStatus === 'pending');
        pending.forEach((r: any) => {
          items.push({
            _id: r._id,
            type: 'report',
            icon: '📋',
            title: 'Relatório pendente de validação',
            message: `O relatório de ${this.patientName(r.patient)} aguarda a sua revisão.`,
            date: r.createdAt,
            read: false,
          });
        });

        const scheduled = transplants.filter((t: any) => t.status === 'scheduled');
        scheduled.forEach((t: any) => {
          items.push({
            _id: t._id,
            type: 'transplant',
            icon: '🏥',
            title: 'Cirurgia agendada',
            message: `Transplante para ${this.receiverName(t)} agendado para ${(t.scheduledDate ?? '').slice(0, 10)}.`,
            date: t.scheduledDate ?? t.createdAt,
            read: false,
          });
        });

        this.notifications = items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  markRead(n: any): void { n.read = true; }
  markAllRead(): void { this.notifications.forEach(n => n.read = true); }

  get unreadCount(): number { return this.notifications.filter(n => !n.read).length; }

  patientName(obj: any): string {
    if (!obj) return 'paciente';
    const u = typeof obj.user === 'object' ? obj.user : null;
    return u?.name ?? obj.processNumber ?? 'paciente';
  }

  receiverName(t: any): string {
    const r = t.receiver;
    if (!r) return 'recetor';
    const p = r.patient ?? r;
    const u = typeof p.user === 'object' ? p.user : null;
    return u?.name ?? 'recetor';
  }

  timeAgo(dateStr: string): string {
    if (!dateStr) return '';
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins  = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days  = Math.floor(diff / 86400000);
    if (days > 0)  return `há ${days} dia${days > 1 ? 's' : ''}`;
    if (hours > 0) return `há ${hours} hora${hours > 1 ? 's' : ''}`;
    return `há ${Math.max(1, mins)} min`;
  }
}
