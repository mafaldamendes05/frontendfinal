import { Patient } from './patient.model';
import { Organ } from './organ.model';

export interface Receiver {
  _id?: string;
  patient: Patient | string;
  clinicalEvaluation: string;
  organ: Organ | string;
  status: 'waiting' | 'inactive' | 'transplanted' | 'removed';
  entryDate?: string;
  observations?: string;
  createdAt?: string;
  updatedAt?: string;
}