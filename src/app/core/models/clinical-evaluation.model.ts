export interface ClinicalEvaluation {
  _id?: string;
  report: string;
  patient: string;
  doctor: string;
  decision: 'pending' | 'eligible' | 'needsMoreExams' | 'notEligible';
  priority?: number;
  observations?: string;
  evaluationDate?: string;
  createdAt?: string;
  updatedAt?: string;
}