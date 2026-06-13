import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';

import { Donor } from '../models/donor.model';

@Injectable({ providedIn: 'root' })
export class DonorService {
  private http = inject(HttpClient);
  private readonly baseUrl = '/api/donors';

  getDonors(): Observable<Donor[]> {
    return this.http.get<Donor[]>(this.baseUrl).pipe(catchError(this.handleError<Donor[]>([])));
  }

  getDonor(id: string): Observable<Donor | undefined> {
    return this.http.get<Donor>(`${this.baseUrl}/${id}`).pipe(catchError(this.handleError<Donor>()));
  }

  create(donor: Donor): Observable<Donor | undefined> {
    return this.http.post<Donor>(this.baseUrl, donor).pipe(catchError(this.handleError<Donor>()));
  }

  update(id: string, donor: Donor): Observable<Donor | undefined> {
    return this.http.put<Donor>(`${this.baseUrl}/${id}`, donor).pipe(catchError(this.handleError<Donor>()));
  }

  delete(id: string): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/${id}`).pipe(catchError(this.handleError<unknown>()));
  }

  private handleError<T>(fallback?: T) {
    return (error: unknown): Observable<T> => {
      console.error('[DonorService]', error);
      return of(fallback as T);
    };
  }
}