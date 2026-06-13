import { Component, OnInit, inject, effect } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { catchError, of, filter } from 'rxjs';

import { AuthService } from './core/services/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class AppComponent implements OnInit {
  authService = inject(AuthService);
  private router = inject(Router);
  private http = inject(HttpClient);

  pendingCount = 0;
  userName    = '';
  userEmail   = '';
  pageTitle   = 'Dashboard';
  photoUrl: string | null = null;

  private pageTitles: Record<string, string> = {
    '/dashboard': 'Dashboard',
    '/pending-reports': 'Validação de Relatórios',
    '/clinical-evaluations': 'Avaliações Clínicas',
    '/donors': 'Dadores',
    '/receivers': 'Recetores',
    '/compatibilities': 'Compatibilidades',
    '/transplants': 'Transplantes',
    '/notifications': 'Notificações'
  };

  constructor() {
    // Reage automaticamente sempre que o utilizador muda (login / logout / troca de conta)
    effect(() => {
      const user = this.authService.user();
      if (user) {
        this.userName  = user.name;
        this.userEmail = user.email;
        this.refreshPhoto();
        this.loadPendingCount();
      } else {
        this.userName    = '';
        this.userEmail   = '';
        this.photoUrl    = null;
        this.pendingCount = 0;
      }
    });
  }

  ngOnInit(): void {
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd)
    ).subscribe((e) => {
      this.pageTitle = this.pageTitles[e.urlAfterRedirects] || 'TransplantMatch';
      this.refreshPhoto();
      if (this.authService.isAuthenticated()) this.loadPendingCount();
    });
  }

  loadPendingCount(): void {
    this.http.get<any[]>('/api/reports').pipe(catchError(() => of([]))).subscribe(
      (reports) => this.pendingCount = reports.filter(r => r.validationStatus === 'pending').length
    );
  }

  refreshPhoto(): void {
    const user = this.authService.user();
    if (!user) return;
    this.photoUrl = localStorage.getItem(`transplant.photo.${user.id}`);
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}