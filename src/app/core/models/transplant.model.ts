export interface Transplant {
  _id?: string;
  donor: string;
  receiver: string;
  organ: string;
  doctor: string;
  compatibility?: string;
  transplantDate?: string;
  observations?: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  createdAt?: string;
  updatedAt?: string;
}