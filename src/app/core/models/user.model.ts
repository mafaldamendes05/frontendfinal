export interface User {
  _id?: string;
  name: string;
  email: string;
  phone?: string;
  sex: 'male' | 'female' | 'other';
  birthDate?: string;
  active?: boolean;
  type: 'patient' | 'doctor' | 'technician';
  createdAt?: string;
  updatedAt?: string;
}

export interface LoginResponse {
  token: string;
}