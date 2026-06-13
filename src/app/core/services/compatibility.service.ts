import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';

import { Compatibility } from '../models/compatibility.model';

@Injectable({ providedIn: 'root' })
export class CompatibilityService {
  private http = inject(HttpClient);
  private readonly baseUrl = '/api/compatibilities';

  getAll(): Observable<Compatibility[]> {
    return this.http.get<Compatibility[]>(this.baseUrl).pipe(catchError(this.handleError<Compatibility[]>([])));
  }

  get(id: string): Observable<Compatibility | undefined> {
    return this.http.get<Compatibility>(`${this.baseUrl}/${id}`).pipe(catchError(this.handleError<Compatibility>()));
  }

  calculate(donorId: string, receiverId: string): Observable<Compatibility | undefined> {
    return this.http.post<Compatibility>(`${this.baseUrl}/calculate`, { donorId, receiverId }).pipe(catchError(this.handleError<Compatibility>()));
  }

  private handleError<T>(fallback?: T) {
    return (error: unknown): Observable<T> => {
      console.error('[CompatibilityService]', error);
      return of(fallback as T);
    };
  }
}