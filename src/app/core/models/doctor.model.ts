import { User } from './user.model';

export interface Doctor {
  _id?: string;
  user: User | string;
  orderNumber: number;
  specialty: string;
  createdAt?: string;
  updatedAt?: string;
}