import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';

import { Receiver } from '../models/receiver.model';
import { Donor } from '../models/donor.model';

@Injectable({ providedIn: 'root' })
export class ReceiverService {
  private http = inject(HttpClient);
  private readonly baseUrl = '/api/receivers';

  getReceivers(): Observable<Receiver[]> {
    return this.http.get<Receiver[]>(this.baseUrl).pipe(catchError(this.handleError<Receiver[]>([])));
  }

  getReceiver(id: string): Observable<Receiver | undefined> {
    return this.http.get<Receiver>(`${this.baseUrl}/${id}`).pipe(catchError(this.handleError<Receiver>()));
  }

  getCompatibleDonors(id: string): Observable<Donor[]> {
    return this.http.get<Donor[]>(`${this.baseUrl}/${id}/compatible-donors`).pipe(catchError(this.handleError<Donor[]>([])));
  }

  create(receiver: Receiver): Observable<Receiver | undefined> {
    return this.http.post<Receiver>(this.baseUrl, receiver).pipe(catchError(this.handleError<Receiver>()));
  }

  update(id: string, receiver: Receiver): Observable<Receiver | undefined> {
    return this.http.put<Receiver>(`${this.baseUrl}/${id}`, receiver).pipe(catchError(this.handleError<Receiver>()));
  }

  delete(id: string): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/${id}`).pipe(catchError(this.handleError<unknown>()));
  }

  private handleError<T>(fallback?: T) {
    return (error: unknown): Observable<T> => {
      console.error('[ReceiverService]', error);
      return of(fallback as T);
    };
  }
}