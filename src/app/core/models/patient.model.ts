import { User } from './user.model';

export interface Patient {
  _id?: string;
  user: User | string;
  processNumber: number;
  bloodGroup: string;
  rhFactor: 'positive' | 'negative';
  createdAt?: string;
  updatedAt?: string;
}