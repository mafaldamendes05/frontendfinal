import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { catchError, forkJoin, of, timeout } from 'rxjs';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);
  router = inject(Router);

  loading = true;
  today   = new Date().toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  stats = { pendingReports: 0, waitingReceivers: 0, activeDonors: 0, scheduledTransplants: 0 };
  allTransplants: any[] = [];

  // Calendar state
  calMonth = new Date().getMonth();
  calYear  = new Date().getFullYear();
  selectedDay: Date | null = null;
  selectedTransplants: any[] = [];
  private transplantMap = new Map<string, any[]>();

  ngOnInit(): void {
    forkJoin({
      reports:     this.http.get<any[]>('/api/reports').pipe(timeout(8000), catchError(() => of([]))),
      donors:      this.http.get<any[]>('/api/donors').pipe(timeout(8000), catchError(() => of([]))),
      receivers:   this.http.get<any[]>('/api/receivers').pipe(timeout(8000), catchError(() => of([]))),
      transplants: this.http.get<any[]>('/api/transplants').pipe(timeout(8000), catchError(() => of([]))),
    }).subscribe({
      next: ({ reports, donors, receivers, transplants }) => {
        this.stats = {
          pendingReports:       reports.filter((r: any) => r.validationStatus === 'pending').length,
          waitingReceivers:     receivers.filter((r: any) => r.status === 'waiting').length,
          activeDonors:         donors.filter((d: any) => d.status === 'active').length,
          scheduledTransplants: transplants.filter((t: any) => t.status === 'scheduled').length,
        };
        this.allTransplants = transplants;
        this.buildTransplantMap();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); }
    });
  }

  // ── Calendar ───────────────────────────────────────────────────────────────

  get calendarTitle(): string {
    return new Date(this.calYear, this.calMonth, 1)
      .toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
  }

  get calendarWeeks(): (Date | null)[][] {
    const firstDay = new Date(this.calYear, this.calMonth, 1);
    const lastDay  = new Date(this.calYear, this.calMonth + 1, 0);

    // Monday-first: Sun(0)→6, Mon(1)→0, …
    let startDow = firstDay.getDay();
    startDow = startDow === 0 ? 6 : startDow - 1;

    const weeks: (Date | null)[][] = [];
    let week: (Date | null)[] = Array(startDow).fill(null);

    for (let d = 1; d <= lastDay.getDate(); d++) {
      week.push(new Date(this.calYear, this.calMonth, d));
      if (week.length === 7) { weeks.push(week); week = []; }
    }
    while (week.length > 0 && week.length < 7) week.push(null);
    if (week.length) weeks.push(week);

    return weeks;
  }

  private dk(d: Date): string {
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  }

  private buildTransplantMap(): void {
    this.transplantMap.clear();
    this.allTransplants
      .filter(t => t.status === 'scheduled' && t.transplantDate)
      .forEach(t => {
        const key = this.dk(new Date(t.transplantDate));
        if (!this.transplantMap.has(key)) this.transplantMap.set(key, []);
        this.transplantMap.get(key)!.push(t);
      });
  }

  dayTransplants(d: Date | null): any[] {
    if (!d) return [];
    return this.transplantMap.get(this.dk(d)) ?? [];
  }

  isToday(d: Date | null): boolean {
    if (!d) return false;
    const t = new Date();
    return d.getDate() === t.getDate() && d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear();
  }

  isSelected(d: Date | null): boolean {
    if (!d || !this.selectedDay) return false;
    return this.dk(d) === this.dk(this.selectedDay);
  }

  selectDay(d: Date | null): void {
    if (!d) return;
    if (this.selectedDay && this.dk(d) === this.dk(this.selectedDay)) {
      this.selectedDay = null; this.selectedTransplants = [];
    } else {
      this.selectedDay = d;
      this.selectedTransplants = this.dayTransplants(d);
    }
    this.cdr.detectChanges();
  }

  prevMonth(): void {
    if (this.calMonth === 0) { this.calMonth = 11; this.calYear--; }
    else this.calMonth--;
    this.selectedDay = null; this.selectedTransplants = [];
    this.cdr.detectChanges();
  }

  nextMonth(): void {
    if (this.calMonth === 11) { this.calMonth = 0; this.calYear++; }
    else this.calMonth++;
    this.selectedDay = null; this.selectedTransplants = [];
    this.cdr.detectChanges();
  }

  selectedDateLabel(): string {
    if (!this.selectedDay) return '';
    return this.selectedDay.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  patientName(obj: any): string {
    if (!obj) return '—';
    const u = typeof obj.user === 'object' ? obj.user : null;
    return u?.name ?? '—';
  }

  organName(obj: any): string {
    if (!obj) return '—';
    if (typeof obj === 'string') return obj;
    return obj.name ?? obj.type ?? '—';
  }

  transplantTime(t: any): string {
    if (!t.transplantDate) return '';
    return new Date(t.transplantDate).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  }
}
