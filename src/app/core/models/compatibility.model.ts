export interface Compatibility {
  _id?: string;
  donor: string;
  receiver: string;
  score: number;
  classification: 'incompatible' | 'low' | 'medium' | 'high' | 'excellent';
  matchDetails?: string;
  calculationDate?: string;
  createdAt?: string;
  updatedAt?: string;
}