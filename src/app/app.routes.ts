import { Routes } from '@angular/router';

import { LoginComponent } from './features/login/login.component';
import { RegisterComponent } from './features/register/register.component';
import { authGuard } from './core/guards/auth.guard';

import { DashboardComponent } from './features/doctors/dashboard/dashboard.component';
import { PendingReportsComponent } from './features/doctors/pending-reports/pending-reports.component';
import { ClinicalEvaluationsComponent } from './features/doctors/clinical-evaluations/clinical-evaluations.component';
import { DonorsComponent } from './features/doctors/donors/donors.component';
import { ReceiversComponent } from './features/doctors/receivers/receivers.component';
import { CompatibilitiesComponent } from './features/doctors/compatibilities/compatibilities.component';
import { TransplantsComponent } from './features/doctors/transplants/transplants.component';
import { NotificationsComponent } from './features/doctors/notifications/notifications.component';
import { DoctorProfileComponent } from './features/doctors/doctor-profile/doctor-profile.component';

import { TechnicianDashboardComponent } from './features/technicians/dashboard/technician-dashboard.component';
import { PatientsComponent } from './features/technicians/patients/patients.component';
import { ReportsComponent } from './features/technicians/reports/reports.component';
import { NewReportComponent } from './features/technicians/new-report/new-report.component';
import { ProfileComponent } from './features/technicians/profile/profile.component';
import { CreatePatientComponent } from './features/technicians/create-patient/create-patient.component';
import { PatientDashboardComponent } from './features/patients/patient-dashboard/patient-dashboard.component';
import { AdminDashboardComponent } from './features/admin/admin-dashboard/admin-dashboard.component';

export const routes: Routes = [
  { path: '', redirectTo: '/dashboard', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },

  // Doctor routes
  { path: 'dashboard',            component: DashboardComponent,          canActivate: [authGuard] },
  { path: 'pending-reports',      component: PendingReportsComponent,     canActivate: [authGuard] },
  { path: 'clinical-evaluations', component: ClinicalEvaluationsComponent, canActivate: [authGuard] },
  { path: 'donors',               component: DonorsComponent,             canActivate: [authGuard] },
  { path: 'receivers',            component: ReceiversComponent,          canActivate: [authGuard] },
  { path: 'compatibilities',      component: CompatibilitiesComponent,    canActivate: [authGuard] },
  { path: 'transplants',          component: TransplantsComponent,        canActivate: [authGuard] },
  { path: 'notifications',        component: NotificationsComponent,      canActivate: [authGuard] },
  { path: 'doctor-profile',       component: DoctorProfileComponent,      canActivate: [authGuard] },

  // Technician routes
  { path: 'technician-dashboard', component: TechnicianDashboardComponent, canActivate: [authGuard] },
  { path: 'patients',             component: PatientsComponent,           canActivate: [authGuard] },
  { path: 'reports',              component: ReportsComponent,            canActivate: [authGuard] },
  { path: 'new-report',           component: NewReportComponent,          canActivate: [authGuard] },
  { path: 'profile',              component: ProfileComponent,            canActivate: [authGuard] },
  { path: 'create-patient',      component: CreatePatientComponent,      canActivate: [authGuard] },

  // Patient routes
  { path: 'patient-dashboard',   component: PatientDashboardComponent,   canActivate: [authGuard] },

  // Admin routes
  { path: 'admin',               component: AdminDashboardComponent,     canActivate: [authGuard] },

  { path: '**', redirectTo: '/dashboard' }
];
