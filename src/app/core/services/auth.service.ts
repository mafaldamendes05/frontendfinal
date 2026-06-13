import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, timeout } from 'rxjs';

import { LoginResponse } from '../models/user.model';

const TOKEN_KEY = 'transplant.token';
const USER_KEY = 'transplant.user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  readonly user = signal<{ id: string; type: string; name: string; email: string } | null>(this.loadUser());

  login(email: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/users/login', { email, password }).pipe(
      timeout(8000),
      tap((res) => {
        if (!res?.token) throw new Error('NO_TOKEN');
        localStorage.setItem(TOKEN_KEY, res.token);
        const payload = JSON.parse(atob(res.token.split('.')[1]));
        const userData = { id: payload.id, type: payload.type, name: payload.name ?? email, email: payload.email ?? email };
        localStorage.setItem(USER_KEY, JSON.stringify(userData));
        this.user.set(userData);
      })
    );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.user.set(null);
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  isAuthenticated(): boolean {
    return this.getToken() !== null;
  }

  private loadUser(): { id: string; type: string; name: string; email: string } | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      const u = JSON.parse(raw);
      return { id: u.id, type: u.type, name: u.name ?? '', email: u.email ?? '' };
    } catch {
      return null;
    }
  }
}
