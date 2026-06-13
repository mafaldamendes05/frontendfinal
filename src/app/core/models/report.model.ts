export interface Report {
  _id?: string;
  patient: string;
  organ: string;
  technician: string;
  doctor?: string;
  reportType: 'donor' | 'receiver';
  cholesterol?: number;
  glycemia?: number;
  creatinine?: number;
  hla?: string;
  bloodPressure?: string;
  imc?: number;
  clinicalStatus: 'stable' | 'moderate' | 'critical';
  weight?: number;
  glomerularFiltrationRate?: number;
  bilirubin?: number;
  cReactiveProtein?: number;
  hemoglobin?: number;
  platelets?: number;
  hivSerology?: boolean;
  hepatitisBSerology?: boolean;
  hepatitisCSerology?: boolean;
  validationStatus: 'pending' | 'validated';
  validationDate?: string;
  resultDate?: string;
  createdAt?: string;
  updatedAt?: string;
}