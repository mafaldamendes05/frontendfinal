import { Patient } from './patient.model';
import { Organ } from './organ.model';

export interface Donor {
  _id?: string;
  patient: Patient | string;
  clinicalEvaluation: string;
  organ: Organ | string;
  status: 'active' | 'inactive' | 'temporarilyUnavailable' | 'donated';
  entryDate?: string;
  observations?: string;
  createdAt?: string;
  updatedAt?: string;
}