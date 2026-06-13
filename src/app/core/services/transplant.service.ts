import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';

import { Transplant } from '../models/transplant.model';

@Injectable({ providedIn: 'root' })
export class TransplantService {
  private http = inject(HttpClient);
  private readonly baseUrl = '/api/transplants';

  getAll(): Observable<Transplant[]> {
    return this.http.get<Transplant[]>(this.baseUrl).pipe(catchError(this.handleError<Transplant[]>([])));
  }

  get(id: string): Observable<Transplant | undefined> {
    return this.http.get<Transplant>(`${this.baseUrl}/${id}`).pipe(catchError(this.handleError<Transplant>()));
  }

  create(transplant: Transplant): Observable<Transplant | undefined> {
    return this.http.post<Transplant>(this.baseUrl, transplant).pipe(catchError(this.handleError<Transplant>()));
  }

  private handleError<T>(fallback?: T) {
    return (error: unknown): Observable<T> => {
      console.error('[TransplantService]', error);
      return of(fallback as T);
    };
  }
}